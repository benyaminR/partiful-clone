import type { FastifyInstance } from 'fastify'
import { asc, eq } from 'drizzle-orm'
import type { ActivityFeed, ApiError } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { findVisibleEvent } from './event-routes.ts'
import { displayNameOf } from './guests.ts'
import { photoUrl } from './photo-album.ts'
import { feedPosts, photos, users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

/** View an Event's Activity Feed: anyone who can see the Event reads it. */
export function registerActivityFeedRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string): void {
  app.get<{ Params: { id: string } }>('/events/:id/feed', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send({ error: 'unauthenticated', message: 'Log in to continue' } satisfies ApiError)
    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send({ error: 'event_not_found', message: 'This Event does not exist' } satisfies ApiError)

    // Every post is a Photo Post for now, so each has its photo.
    const rows = await db.select({ post: feedPosts, authorEmail: users.email, photo: photos }).from(feedPosts)
      .innerJoin(users, eq(users.id, feedPosts.authorId))
      .innerJoin(photos, eq(photos.id, feedPosts.photoId))
      .where(eq(feedPosts.eventId, event.id))
      .orderBy(asc(feedPosts.createdAt))
    return {
      posts: rows.map(({ post, authorEmail, photo }) => ({
        id: post.id,
        kind: 'Photo',
        author: { id: post.authorId, displayName: displayNameOf(authorEmail) },
        postedAt: post.createdAt.toISOString(),
        photo: { id: photo.id, url: photoUrl(photo.storageKey) },
      })),
    } satisfies ActivityFeed
  })
}
