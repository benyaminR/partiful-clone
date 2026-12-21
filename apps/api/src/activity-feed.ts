import { and, asc, eq, inArray, notExists } from 'drizzle-orm'
import { giphyGifUrl, type ActivityFeed, type Comment, type Event, type GuestStatus, type MentionableUsers } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { readManageHosts } from './cohosts.ts'
import { displayNameOf, guestStatusesShownTo, readGuest, readGuestList } from './guests.ts'
import { commentPhotos, feedPosts, mentions, users } from './schema.ts'

/** The Guest Statuses whose Guests may comment; every other Guest and viewer reads only (SPEC 2.3). */
const COMMENTING_GUEST_STATUSES: readonly GuestStatus[] = ['Going', 'Maybe']

/** Whether `userId` may comment on the Event's Activity Feed: its Hosts, Cohosts and Going or Maybe Guests may (SPEC 2.3). */
export async function canComment(db: Database, event: Pick<Event, 'id' | 'viewerRole'>, userId: string): Promise<boolean> {
  if (event.viewerRole !== null) return true
  const guest = await readGuest(db, event.id, userId)
  return guest !== null && COMMENTING_GUEST_STATUSES.includes(guest.status)
}

/** The Event's Comments, earliest first, each with its replies, earliest first. */
export async function readComments(db: Database, eventId: string): Promise<ActivityFeed['comments']> {
  const rows = await selectComments(db).where(eq(feedPosts.eventId, eventId)).orderBy(asc(feedPosts.createdAt), asc(feedPosts.id))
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
      .values({ eventId, authorId, text, parentId: parentId ?? null, gifId: gifId ?? null, photoId: photoId ?? null })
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

function toComment({ post, authorEmail }: { post: typeof feedPosts.$inferSelect, authorEmail: string }, mentioned: Comment['mentions']): Comment {
  return {
    id: post.id,
    eventId: post.eventId,
    parentId: post.parentId,
    author: { id: post.authorId, displayName: displayNameOf(authorEmail) },
    text: post.text,
    gif: post.gifId === null ? null : { id: post.gifId, url: giphyGifUrl(post.gifId) },
    photo: post.photoId === null ? null : { url: commentPhotoUrl(post.photoId) },
    mentions: mentioned,
    createdAt: post.createdAt.toISOString(),
  }
}

/** The Comment with `id` on the Event, if there is one. */
export async function findComment(db: Database, eventId: string, id: string): Promise<{ authorId: string, parentId: string | null } | undefined> {
  const [comment] = await db.select({ authorId: feedPosts.authorId, parentId: feedPosts.parentId }).from(feedPosts)
    .where(and(eq(feedPosts.eventId, eventId), eq(feedPosts.id, id)))
  return comment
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
      notExists(db.select({ id: feedPosts.id }).from(feedPosts).where(eq(feedPosts.photoId, commentPhotos.id))),
    ))
  return photo !== undefined
}

/** The ids of the Comment Photos uploaded to the Event. */
export async function readCommentPhotoIds(db: Database, eventId: string): Promise<string[]> {
  const photos = await db.select({ id: commentPhotos.id }).from(commentPhotos).where(eq(commentPhotos.eventId, eventId))
  return photos.map(({ id }) => id)
}

/** Comment Photos live under their own prefix in object storage, keyed by their id. */
export const commentPhotoStorageKey = (id: string) => `comment-photos/${id}`

/** Where the API serves the Comment Photo with `id`. */
export const commentPhotoUrl = (id: string) => `/comment-photos/${id}`
