import type { FastifyInstance } from 'fastify'
import { commentRequestSchema, type ActivityFeed, type ActivityFeedUpdate, type ApiError } from '@partiful-clone/shared'
import { canComment, findComment, postComment, readComments } from './activity-feed.ts'
import type { Database } from './database.ts'
import { EVENT_NOT_FOUND, findVisibleEvent } from './event-routes.ts'
import { registerLiveRoute, type LiveUpdates } from './live-updates.ts'
import { notify } from './notifications.ts'
import { readSignedInUser } from './sessions.ts'

/** An Event's Activity Feed: read it, post Comments and replies to it, and get them live while the Event page is open. */
export function registerActivityFeedRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string, liveUpdates: LiveUpdates): void {
  // Whoever can see the Event may listen, as they may read its Activity Feed.
  registerLiveRoute<{ id: string }>(app, {
    path: '/events/:id/activity-feed/live',
    accessTokenSecret,
    liveUpdates,
    findTopic: async (user, { id }) => {
      const event = await findVisibleEvent(db, id, user)
      return event === undefined ? { statusCode: 404, error: EVENT_NOT_FOUND } : { topic: activityFeedTopic(event.id) }
    },
  })

  app.get<{ Params: { id: string } }>('/events/:id/activity-feed', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    return { comments: await readComments(db, event.id), viewerCanComment: await canComment(db, event, user.id) } satisfies ActivityFeed
  })

  app.post<{ Params: { id: string } }>('/events/:id/comments', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)

    if (!await canComment(db, event, user.id)) return reply.code(403).send(CANNOT_COMMENT)

    const parsed = commentRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    const { parentId } = parsed.data
    const parent = parentId === undefined ? undefined : await findComment(db, event.id, parentId)
    if (parentId !== undefined) {
      if (parent === undefined) return reply.code(404).send(COMMENT_NOT_FOUND)
      if (parent.parentId !== null) return reply.code(409).send(REPLY_TO_REPLY)
    }

    const comment = await postComment(db, { eventId: event.id, authorId: user.id, ...parsed.data })
    if (parent !== undefined && parent.authorId !== user.id) {
      await notify(db, [parent.authorId], { kind: 'Comment reply', eventId: event.id, text: `${comment.author.displayName} replied to your Comment on ${event.title}` })
    }
    liveUpdates.publish(activityFeedTopic(event.id), { kind: 'Comment posted', comment } satisfies ActivityFeedUpdate)
    return reply.code(201).send(comment)
  })
}

/** The live topic of an Event's Activity Feed. */
const activityFeedTopic = (eventId: string) => `event:${eventId}`

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }

const CANNOT_COMMENT: ApiError = { error: 'cannot_comment', message: 'Only Hosts and Going or Maybe Guests can comment' }

const COMMENT_NOT_FOUND: ApiError = { error: 'comment_not_found', message: 'This Comment does not exist' }

const REPLY_TO_REPLY: ApiError = { error: 'reply_to_reply', message: 'Replies are one level deep: reply to the Comment instead' }
