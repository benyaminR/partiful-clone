import type { FastifyInstance } from 'fastify'
import { commentRequestSchema, type ActivityFeed, type ActivityFeedUpdate, type ApiError, type Comment, type Event } from '@partiful-clone/shared'
import { canComment, findComment, postComment, readComments, readDatePollResultPosts, readEventChangePosts, readPhotoPosts } from './activity-feed.ts'
import type { Database } from './database.ts'
import { EVENT_NOT_FOUND, findVisibleEvent } from './event-routes.ts'
import { registerLiveRoute, type LiveUpdates } from './live-updates.ts'
import { notify } from './notifications.ts'
import { readSignedInUser } from './sessions.ts'

/** An Event's Activity Feed: read its Comments, Photo Posts, Event Change Posts and Date Poll Result Posts, post Comments and replies to it, and get them live while the Event page is open. */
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
    return {
      comments: await readComments(db, event.id),
      viewerCanComment: await canComment(db, event, user.id),
      photoPosts: await readPhotoPosts(db, event.id),
      eventChangePosts: await readEventChangePosts(db, event.id),
      datePollResultPosts: await readDatePollResultPosts(db, event.id),
    } satisfies ActivityFeed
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

    const repliedTo = await findRepliedTo(db, event.id, parsed.data.parentId)
    if ('error' in repliedTo) return reply.code(repliedTo.statusCode).send(repliedTo.error)
    const { parent } = repliedTo

    const comment = await postComment(db, { eventId: event.id, authorId: user.id, ...parsed.data })
    if (parent !== undefined) await notifyRepliedTo(db, parent.authorId, comment, event)
    liveUpdates.publish(activityFeedTopic(event.id), { kind: 'Comment posted', comment } satisfies ActivityFeedUpdate)
    return reply.code(201).send(comment)
  })
}

/** The Comment `parentId` names for a reply (none for a top-level Comment), or the error to answer a reply that cannot be posted. */
async function findRepliedTo(
  db: Database, eventId: string, parentId: string | undefined,
): Promise<{ parent?: { authorId: string } } | { statusCode: number, error: ApiError }> {
  if (parentId === undefined) return { parent: undefined }
  const parent = await findComment(db, eventId, parentId)
  if (parent === undefined) return { statusCode: 404, error: COMMENT_NOT_FOUND }
  if (parent.parentId !== null) return { statusCode: 409, error: REPLY_TO_REPLY }
  return { parent }
}

/** Tells the author of the Comment `reply` answers, unless they replied to themselves. */
async function notifyRepliedTo(db: Database, parentAuthorId: string, reply: Comment, event: Event): Promise<void> {
  if (parentAuthorId === reply.author.id) return
  await notify(db, [parentAuthorId], { kind: 'Comment reply', eventId: event.id, text: `${reply.author.displayName} replied to your Comment on ${event.title}` })
}

/** The live topic of an Event's Activity Feed. */
const activityFeedTopic = (eventId: string) => `event:${eventId}`

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }

const CANNOT_COMMENT: ApiError = { error: 'cannot_comment', message: 'Only Hosts and Going or Maybe Guests can comment' }

const COMMENT_NOT_FOUND: ApiError = { error: 'comment_not_found', message: 'This Comment does not exist' }

const REPLY_TO_REPLY: ApiError = { error: 'reply_to_reply', message: 'Replies are one level deep: reply to the Comment instead' }
