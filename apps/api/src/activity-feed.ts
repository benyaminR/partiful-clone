import { and, asc, eq, isNull, or } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { ActivityFeed, Comment, Event, GuestStatus, PhotoPost } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { displayNameOf, readGuest } from './guests.ts'
import { photoUrl } from './photo-album.ts'
import { feedPosts, photos, users } from './schema.ts'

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
  const rows = await selectComments(db).where(and(eq(feedPosts.eventId, eventId), eq(feedPosts.kind, 'Comment'))).orderBy(asc(feedPosts.createdAt), asc(feedPosts.id))
  const comments = rows.map(toComment)
  return comments
    .filter(({ parentId }) => parentId === null)
    .map((comment) => ({ ...comment, replies: comments.filter(({ parentId }) => parentId === comment.id) }))
}

/** Posts `authorId`'s Comment on the Event's Activity Feed, replying to `parentId` if given. */
export async function postComment(db: Database, { eventId, authorId, text, parentId }: { eventId: string, authorId: string, text: string, parentId?: string }): Promise<Comment> {
  const [posted] = await db.insert(feedPosts).values({ eventId, authorId, text, parentId: parentId ?? null }).returning({ id: feedPosts.id })
  const [row] = await selectComments(db).where(eq(feedPosts.id, posted!.id))
  return toComment(row!)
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

function toComment({ post, authorEmail }: { post: typeof feedPosts.$inferSelect, authorEmail: string }): Comment {
  return {
    id: post.id,
    eventId: post.eventId,
    parentId: post.parentId,
    author: { id: post.authorId, displayName: displayNameOf(authorEmail) },
    text: post.text!,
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
