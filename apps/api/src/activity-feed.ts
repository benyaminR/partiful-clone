import { and, asc, eq, inArray, isNull, ne, notExists, or } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import {
  describeEventChanges, giphyGifUrl, type ActivityFeed, type Comment, type DatePollResultPost, type Event, type EventChange, type EventChangePost,
  type GuestStatus, type MentionableUsers, type PhotoPost,
} from '@partiful-clone/shared'
import { isBlocked } from './blocks.ts'
import type { Database } from './database.ts'
import { readManageHosts } from './cohosts.ts'
import { displayNameOf, guestStatusesShownTo, readGuest, readGuestList } from './guests.ts'
import { notify, type Transaction } from './notifications.ts'
import { photoUrl } from './photo-album.ts'
import { commentPhotos, datePollOptions, events, feedPosts, guests, mentions, photos, users } from './schema.ts'

/** The Guest Statuses whose Guests may comment; every other Guest and viewer reads only (SPEC 2.3). */
const COMMENTING_GUEST_STATUSES: readonly GuestStatus[] = ['Going', 'Maybe']

/**
 * Whether `userId` may comment on the Event's Activity Feed: its Hosts, Cohosts and Going or Maybe Guests may (SPEC 2.3),
 * unless the Event's Host Blocks them, even as a Cohost (SPEC 2.5).
 */
export async function canComment(db: Database, event: Pick<Event, 'id' | 'viewerRole' | 'host'>, userId: string): Promise<boolean> {
  if (await isBlocked(db, event.host.id, userId)) return false
  if (event.viewerRole !== null) return true
  const guest = await readGuest(db, event.id, userId)
  return guest !== null && COMMENTING_GUEST_STATUSES.includes(guest.status)
}

/** The Event's Comments, earliest first, each with its replies, earliest first. */
export async function readComments(db: Database, eventId: string): Promise<ActivityFeed['comments']> {
  const rows = await selectComments(db).where(and(eq(feedPosts.eventId, eventId), eq(feedPosts.kind, 'Comment'))).orderBy(asc(feedPosts.createdAt), asc(feedPosts.id))
  const mentioned = await readMentions(db, rows.map(({ post }) => post.id))
  const comments = rows.map((row) => toComment(row, mentioned.get(row.post.id) ?? []))
  return comments
    .filter(({ parentId }) => parentId === null)
    .map((comment) => ({ ...comment, replies: comments.filter(({ parentId }) => parentId === comment.id) }))
}

/** Posts `authorId`'s Comment on the Event's Activity Feed, replying to `parentId` if given. */
export async function postComment(
  db: Database,
  { eventId, authorId, text, parentId, gifId, photoId, mentionedUserIds = [] }: {
    eventId: string, authorId: string, text: string, parentId?: string, gifId?: string, photoId?: string, mentionedUserIds?: string[]
  },
): Promise<Comment> {
  const id = await db.transaction(async (tx) => {
    const [posted] = await tx.insert(feedPosts)
      .values({ eventId, authorId, text, parentId: parentId ?? null, gifId: gifId ?? null, commentPhotoId: photoId ?? null })
      .returning({ id: feedPosts.id })
    if (mentionedUserIds.length > 0) await tx.insert(mentions).values(mentionedUserIds.map((userId) => ({ feedPostId: posted!.id, userId })))
    return posted!.id
  })
  const [row] = await selectComments(db).where(eq(feedPosts.id, id))
  return toComment(row!, (await readMentions(db, [id])).get(id) ?? [])
}

/** The Users each of the Comments with `feedPostIds` mentions, by Comment id. */
async function readMentions(db: Database, feedPostIds: string[]): Promise<Map<string, Comment['mentions']>> {
  const mentioned = new Map<string, Comment['mentions']>()
  if (feedPostIds.length === 0) return mentioned
  const rows = await db.select({ feedPostId: mentions.feedPostId, id: users.id, email: users.email }).from(mentions)
    .innerJoin(users, eq(users.id, mentions.userId))
    .where(inArray(mentions.feedPostId, feedPostIds))
  for (const { feedPostId, id, email } of rows) mentioned.set(feedPostId, [...mentioned.get(feedPostId) ?? [], { id, displayName: displayNameOf(email) }])
  return mentioned
}

/**
 * Whom `viewerId` may @mention in a Comment on the Event: its Host and Cohosts, then the Guests its Guest List shows them,
 * never themselves.
 */
export async function readMentionableUsers(db: Database, event: Pick<Event, 'id' | 'viewerRole' | 'guestListDisplay'>, viewerId: string): Promise<MentionableUsers> {
  const { host, cohosts } = await readManageHosts(db, event.id)
  const { guests } = await readGuestList(db, event.id, guestStatusesShownTo(event))
  const offered = new Map<string, MentionableUsers['users'][number]>()
  for (const { id, displayName } of [host, ...cohosts, ...guests]) if (id !== viewerId && !offered.has(id)) offered.set(id, { id, displayName })
  return { users: [...offered.values()] }
}

const selectComments = (db: Database) => db.select({ post: feedPosts, authorEmail: users.email })
  .from(feedPosts)
  .innerJoin(users, eq(users.id, feedPosts.authorId))
  .$dynamic()

/** The Event's Photo Posts, oldest first. */
export async function readPhotoPosts(db: Database, eventId: string): Promise<PhotoPost[]> {
  const rows = await db.select({ post: feedPosts, authorEmail: users.email, photo: photos }).from(feedPosts)
    .innerJoin(users, eq(users.id, feedPosts.authorId))
    .innerJoin(photos, eq(photos.id, feedPosts.photoId))
    .where(and(eq(feedPosts.eventId, eventId), eq(feedPosts.kind, 'Photo')))
    .orderBy(asc(feedPosts.createdAt), asc(feedPosts.id))
  return rows.map(({ post, authorEmail, photo }) => ({
    id: post.id,
    kind: 'Photo',
    author: { id: post.authorId, displayName: displayNameOf(authorEmail) },
    postedAt: post.createdAt.toISOString(),
    photo: { id: photo.id, url: photoUrl(photo.storageKey) },
  }))
}

function toComment({ post, authorEmail }: { post: typeof feedPosts.$inferSelect, authorEmail: string }, mentioned: Comment['mentions']): Comment {
  return {
    id: post.id,
    eventId: post.eventId,
    parentId: post.parentId,
    author: { id: post.authorId, displayName: displayNameOf(authorEmail) },
    text: post.text!,
    gif: post.gifId === null ? null : { id: post.gifId, url: giphyGifUrl(post.gifId) },
    photo: post.commentPhotoId === null ? null : { url: commentPhotoUrl(post.commentPhotoId) },
    mentions: mentioned,
    createdAt: post.createdAt.toISOString(),
  }
}

/** The Comment with `id` on the Event, if there is one. A reply to a Blast is not a Comment: only the Blast's recipients and the Event's Hosts and Cohosts may know of it. */
export async function findComment(db: Database, eventId: string, id: string): Promise<{ authorId: string, parentId: string | null } | undefined> {
  const parents = alias(feedPosts, 'parents')
  const [comment] = await db.select({ authorId: feedPosts.authorId, parentId: feedPosts.parentId }).from(feedPosts)
    .leftJoin(parents, eq(parents.id, feedPosts.parentId))
    .where(and(eq(feedPosts.eventId, eventId), eq(feedPosts.id, id), eq(feedPosts.kind, 'Comment'), or(isNull(feedPosts.parentId), eq(parents.kind, 'Comment'))))
  return comment
}

/** An Event's details an Event Change Post compares before and after an edit. */
type EventDetails = Pick<typeof events.$inferSelect, 'status' | 'title' | 'startsAt' | 'endsAt' | 'timezone' | 'locationText' | 'locationLatitude' | 'locationLongitude'>

/**
 * Posts an Event Change Post by `authorId` when their edit changed a Published Event's date, time or location, and
 * notifies every other Guest once. Any other edit, and any edit of a Draft or Cancelled Event, posts nothing.
 */
export async function postEventChange(tx: Transaction, { eventId, authorId, before, after }: { eventId: string, authorId: string, before: EventDetails, after: EventDetails }): Promise<void> {
  if (after.status !== 'Published') return
  const changes = eventChangesBetween(before, after)
  if (changes.length === 0) return
  await tx.insert(feedPosts).values({ eventId, authorId, kind: 'Event change', eventChanges: changes })
  const notified = await tx.select({ userId: guests.userId }).from(guests).where(and(eq(guests.eventId, eventId), ne(guests.userId, authorId)))
  await notify(tx, notified.map(({ userId }) => userId), { kind: 'Event change', eventId, text: `${after.title}: ${describeEventChanges(changes)} changed` })
}

/** What changed from `before` to `after`, in the order date, time, location; dates and times as the Event shows them, in its timezone. */
function eventChangesBetween(before: EventDetails, after: EventDetails): EventChange[] {
  const changes: EventChange[] = []
  if (localParts(before, 'date') !== localParts(after, 'date')) changes.push('Date')
  if (localParts(before, 'time') !== localParts(after, 'time')) changes.push('Time')
  if (before.locationText !== after.locationText || before.locationLatitude !== after.locationLatitude || before.locationLongitude !== after.locationLongitude) {
    changes.push('Location')
  }
  return changes
}

/** The Event's start and end dates, or times, as its page shows them in its timezone. */
function localParts({ startsAt, endsAt, timezone }: EventDetails, part: 'date' | 'time'): string {
  const format = new Intl.DateTimeFormat('en-US', part === 'date'
    ? { timeZone: timezone, year: 'numeric', month: 'numeric', day: 'numeric' }
    : { timeZone: timezone, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' })
  return [startsAt, endsAt].map((instant) => instant === null ? '' : format.format(instant)).join(' – ')
}

/** The Event's Event Change Posts, oldest first. */
export async function readEventChangePosts(db: Database, eventId: string): Promise<EventChangePost[]> {
  const rows = await db.select({ post: feedPosts, authorEmail: users.email }).from(feedPosts)
    .innerJoin(users, eq(users.id, feedPosts.authorId))
    .where(and(eq(feedPosts.eventId, eventId), eq(feedPosts.kind, 'Event change')))
    .orderBy(asc(feedPosts.createdAt), asc(feedPosts.id))
  return rows.map(({ post, authorEmail }) => ({
    id: post.id,
    kind: 'Event change',
    author: { id: post.authorId, displayName: displayNameOf(authorEmail) },
    postedAt: post.createdAt.toISOString(),
    changes: post.eventChanges!,
  }))
}

/** Records a Comment Photo `uploaderId` uploaded to the Event, and gives its id. */
export async function addCommentPhoto(db: Database, eventId: string, uploaderId: string): Promise<string> {
  const [photo] = await db.insert(commentPhotos).values({ eventId, uploaderId }).returning({ id: commentPhotos.id })
  return photo!.id
}

/** Whether `uploaderId` uploaded the Comment Photo with `id` to the Event and no Comment has it yet: each Comment Photo belongs to one Comment. */
export async function isOwnCommentPhoto(db: Database, { eventId, uploaderId, id }: { eventId: string, uploaderId: string, id: string }): Promise<boolean> {
  const [photo] = await db.select({ id: commentPhotos.id }).from(commentPhotos)
    .where(and(
      eq(commentPhotos.id, id), eq(commentPhotos.eventId, eventId), eq(commentPhotos.uploaderId, uploaderId),
      notExists(db.select({ id: feedPosts.id }).from(feedPosts).where(eq(feedPosts.commentPhotoId, commentPhotos.id))),
    ))
  return photo !== undefined
}

/** The ids of the Comment Photos uploaded to the Event. */
export async function readCommentPhotoIds(db: Database, eventId: string): Promise<string[]> {
  const uploaded = await db.select({ id: commentPhotos.id }).from(commentPhotos).where(eq(commentPhotos.eventId, eventId))
  return uploaded.map(({ id }) => id)
}

/** Comment Photos live under their own prefix in object storage, keyed by their id. */
export const commentPhotoStorageKey = (id: string) => `comment-photos/${id}`

/** Where the API serves the Comment Photo with `id`. */
export const commentPhotoUrl = (id: string) => `/comment-photos/${id}`

/** The Event's Date Poll Result Posts, oldest first. */
export async function readDatePollResultPosts(db: Database, eventId: string): Promise<DatePollResultPost[]> {
  const rows = await db.select({ post: feedPosts, authorEmail: users.email, option: datePollOptions, timezone: events.timezone }).from(feedPosts)
    .innerJoin(users, eq(users.id, feedPosts.authorId))
    .innerJoin(datePollOptions, eq(datePollOptions.id, feedPosts.datePollOptionId))
    .innerJoin(events, eq(events.id, feedPosts.eventId))
    .where(and(eq(feedPosts.eventId, eventId), eq(feedPosts.kind, 'Date Poll result')))
    .orderBy(asc(feedPosts.createdAt), asc(feedPosts.id))
  return rows.map(({ post, authorEmail, option, timezone }) => ({
    id: post.id,
    kind: 'Date Poll result',
    author: { id: post.authorId, displayName: displayNameOf(authorEmail) },
    postedAt: post.createdAt.toISOString(),
    startsAt: option.startsAt.toISOString(),
    endsAt: option.endsAt?.toISOString() ?? null,
    timezone,
  }))
}
