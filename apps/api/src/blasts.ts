import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm'
import type { Blast, BlastRecipientChoice, Comment, Event, GuestStatus } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { displayNameOf } from './guests.ts'
import { notify } from './notifications.ts'
import { blastRecipients, blasts, feedPosts, guests, users } from './schema.ts'

/**
 * The Guest Statuses each Blast Recipients choice reaches. All is every Guest but the Pending and Declined ones, whom the
 * Event has not let in.
 */
const RECIPIENT_CHOICE_GUEST_STATUSES: Record<BlastRecipientChoice, readonly GuestStatus[]> = {
  'Going': ['Going'],
  'Maybe': ['Maybe'],
  'Invited': ['Invited'],
  'Waitlisted': ['Waitlisted'],
  'All': ['Going', 'Maybe', 'Invited', 'Waitlisted', 'Can\'t Go'],
}

/**
 * Blast images live under their own prefix in object storage, per Event, keyed by a random id per upload: an image uploaded for
 * one Event's Blast can't be sent with another's.
 */
export const blastImageKey = (eventId: string, imageId: string): string => `${eventId}/${imageId}`
export const blastImageStorageKey = (imageKey: string): string => `blast-images/${imageKey}`

/** Where the API serves an image sent with a Blast. */
const blastImageUrl = (imageKey: string): string => `/blast-images/${imageKey}`

/**
 * Sends `authorId`'s Blast to the Event's Guests its Blast Recipients pick out, but not to its author: pins it to the Activity Feed
 * for them and gives each a Notification (unless they muted the Event).
 */
export async function sendBlast(
  db: Database,
  { event, authorId, text, recipients, imageKey }: { event: Event, authorId: string, text: string, recipients: BlastRecipientChoice[], imageKey: string | null },
): Promise<Blast> {
  const guestStatuses = [...new Set(recipients.flatMap((picked) => RECIPIENT_CHOICE_GUEST_STATUSES[picked]))]
  const blastId = await db.transaction(async (tx) => {
    const recipientGuests = await tx.select({ userId: guests.userId }).from(guests)
      .where(and(eq(guests.eventId, event.id), inArray(guests.status, guestStatuses), ne(guests.userId, authorId)))
    const recipientIds = recipientGuests.map(({ userId }) => userId)
    const [post] = await tx.insert(feedPosts).values({ eventId: event.id, authorId, kind: 'Blast', text }).returning({ id: feedPosts.id })
    await tx.insert(blasts).values({ feedPostId: post!.id, recipients, imageKey })
    if (recipientIds.length > 0) await tx.insert(blastRecipients).values(recipientIds.map((userId) => ({ feedPostId: post!.id, userId })))
    return post!.id
  })
  const [blast] = await readBlastsWhere(db, eq(feedPosts.id, blastId))
  await notify(db, await readRecipientIds(db, blastId), {
    kind: 'Blast', eventId: event.id, text: `${blast!.author.displayName} sent a Blast about ${event.title}: ${text}`,
  })
  return blast!
}

/** The Event's Blasts `viewerId` may see, newest first: every one for a Host or Cohost, those they got for anyone else. */
export async function readBlasts(db: Database, event: Pick<Event, 'id' | 'viewerRole'>, viewerId: string): Promise<Blast[]> {
  const ofEvent = and(eq(feedPosts.eventId, event.id), eq(feedPosts.kind, 'Blast'))
  if (event.viewerRole !== null) return readBlastsWhere(db, ofEvent)
  const received = db.select({ feedPostId: blastRecipients.feedPostId }).from(blastRecipients).where(eq(blastRecipients.userId, viewerId))
  return readBlastsWhere(db, and(ofEvent, inArray(feedPosts.id, received)))
}

/** The Blast with `blastId` on the Event if `viewerId` may see it (see `readBlasts`). */
export async function findVisibleBlast(db: Database, event: Pick<Event, 'id' | 'viewerRole'>, blastId: string, viewerId: string): Promise<Blast | undefined> {
  return (await readBlasts(db, event, viewerId)).find(({ id }) => id === blastId)
}

async function readBlastsWhere(db: Database, where: ReturnType<typeof and>): Promise<Blast[]> {
  const rows = await db.select({ post: feedPosts, blast: blasts, authorEmail: users.email }).from(feedPosts)
    .innerJoin(blasts, eq(blasts.feedPostId, feedPosts.id))
    .innerJoin(users, eq(users.id, feedPosts.authorId))
    .where(where)
    .orderBy(desc(feedPosts.createdAt), desc(feedPosts.id))
  if (rows.length === 0) return []
  const blastIds = rows.map(({ post }) => post.id)
  const replies = await db.select({ post: feedPosts, authorEmail: users.email }).from(feedPosts)
    .innerJoin(users, eq(users.id, feedPosts.authorId))
    .where(inArray(feedPosts.parentId, blastIds))
    .orderBy(asc(feedPosts.createdAt), asc(feedPosts.id))
  const recipientRows = await db.select({ feedPostId: blastRecipients.feedPostId }).from(blastRecipients).where(inArray(blastRecipients.feedPostId, blastIds))
  return rows.map(({ post, blast, authorEmail }) => ({
    id: post.id,
    kind: 'Blast',
    eventId: post.eventId,
    author: { id: post.authorId, displayName: displayNameOf(authorEmail) },
    text: post.text!,
    imageUrl: blast.imageKey === null ? null : blastImageUrl(blast.imageKey),
    recipients: blast.recipients,
    recipientCount: recipientRows.filter(({ feedPostId }) => feedPostId === post.id).length,
    postedAt: post.createdAt.toISOString(),
    replies: replies.filter((reply) => reply.post.parentId === post.id).map(toReply),
  }))
}

async function readRecipientIds(db: Database, blastId: string): Promise<string[]> {
  const rows = await db.select({ userId: blastRecipients.userId }).from(blastRecipients).where(eq(blastRecipients.feedPostId, blastId))
  return rows.map(({ userId }) => userId)
}

/** Posts `authorId`'s reply to the Blast on the Activity Feed, and tells the Blast's author unless they replied themselves. */
export async function replyToBlast(db: Database, { event, blast, authorId, text }: { event: Event, blast: Blast, authorId: string, text: string }): Promise<Comment> {
  const [posted] = await db.insert(feedPosts).values({ eventId: event.id, authorId, text, parentId: blast.id }).returning({ id: feedPosts.id })
  const [row] = await db.select({ post: feedPosts, authorEmail: users.email }).from(feedPosts)
    .innerJoin(users, eq(users.id, feedPosts.authorId))
    .where(eq(feedPosts.id, posted!.id))
  const reply = toReply(row!)
  if (blast.author.id !== authorId) {
    await notify(db, [blast.author.id], { kind: 'Comment reply', eventId: event.id, text: `${reply.author.displayName} replied to your Blast on ${event.title}` })
  }
  return reply
}

function toReply({ post, authorEmail }: { post: typeof feedPosts.$inferSelect, authorEmail: string }): Comment {
  return {
    id: post.id,
    eventId: post.eventId,
    parentId: post.parentId,
    author: { id: post.authorId, displayName: displayNameOf(authorEmail) },
    text: post.text!,
    gif: null,
    photo: null,
    mentions: [],
    createdAt: post.createdAt.toISOString(),
  }
}
