import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { commentRequestSchema, type ActivityFeed, type ActivityFeedUpdate, type ApiError, type Comment, type CommentPhoto, type Event } from '@partiful-clone/shared'
import {
  addCommentPhoto, canComment, commentPhotoStorageKey, commentPhotoUrl, findComment, isOwnCommentPhoto, postComment, readComments, readDatePollResultPosts,
  readEventChangePosts, readMentionableUsers, readPhotoPosts,
} from './activity-feed.ts'
import { readBlasts } from './blasts.ts'
import type { Database } from './database.ts'
import { EVENT_NOT_FOUND, findVisibleEvent } from './event-routes.ts'
import { IMAGE_CONTENT_TYPES } from './images.ts'
import { registerLiveRoute, type LiveUpdates } from './live-updates.ts'
import { notify } from './notifications.ts'
import type { ObjectStorage } from './object-storage.ts'
import { readSignedInUser } from './sessions.ts'

/**
 * An Event's Activity Feed: read its Comments, Photo Posts, Event Change Posts, Date Poll Result Posts and the viewer's Blasts,
 * post Comments and replies to it with their GIFs and Comment Photos, and get them live while the Event page is open.
 */
export function registerActivityFeedRoutes(
  app: FastifyInstance, db: Database, accessTokenSecret: string, liveUpdates: LiveUpdates, objectStorage: ObjectStorage,
): void {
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
      blasts: await readBlasts(db, event, user.id),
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

    const checked = await checkPhotoAndMentions(db, event, user.id, parsed.data)
    if ('error' in checked) return reply.code(checked.statusCode).send(checked.error)
    const { mentionedUserIds } = checked

    const comment = await postComment(db, { eventId: event.id, authorId: user.id, ...parsed.data, mentionedUserIds })
    await notifyOfComment(db, comment, event, parent)
    liveUpdates.publish(activityFeedTopic(event.id), { kind: 'Comment posted', comment } satisfies ActivityFeedUpdate)
    return reply.code(201).send(comment)
  })

  app.get<{ Params: { id: string } }>('/events/:id/mentionable-users', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)

    if (!await canComment(db, event, user.id)) return reply.code(403).send(CANNOT_COMMENT)
    return readMentionableUsers(db, event, user.id)
  })

  // A Comment Photo arrives as its raw bytes, before the Comment that shows it is posted.
  app.post<{ Params: { id: string } }>('/events/:id/comment-photos', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)

    if (!await canComment(db, event, user.id)) return reply.code(403).send(CANNOT_COMMENT)

    const contentType = request.headers['content-type']?.split(';')[0]?.trim() ?? ''
    if (!IMAGE_CONTENT_TYPES.includes(contentType) || !Buffer.isBuffer(request.body)) {
      return reply.code(415).send({ error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' } satisfies ApiError)
    }

    const id = await addCommentPhoto(db, event.id, user.id)
    await objectStorage.putObject(commentPhotoStorageKey(id), request.body, contentType)
    return reply.code(201).send({ id, url: commentPhotoUrl(id) } satisfies CommentPhoto)
  })

  app.get<{ Params: { id: string } }>('/comment-photos/:id', async (request, reply) => {
    const id = z.uuid().safeParse(request.params.id)
    const image = id.success ? await objectStorage.readObject(commentPhotoStorageKey(id.data)) : undefined
    if (image === undefined) return reply.code(404).send(COMMENT_PHOTO_NOT_FOUND)
    return reply.type(image.contentType).header('cache-control', 'public, max-age=31536000, immutable').send(Buffer.from(image.body))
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

/**
 * The Users the Comment mentions, once each, or the error to answer a Comment whose Comment Photo the author did not
 * upload to the Event, or who mentions someone they may not.
 */
async function checkPhotoAndMentions(
  db: Database, event: Event, authorId: string, { photoId, mentionedUserIds }: { photoId?: string, mentionedUserIds?: string[] },
): Promise<{ mentionedUserIds: string[] } | { statusCode: number, error: ApiError }> {
  if (photoId !== undefined && !await isOwnCommentPhoto(db, { eventId: event.id, uploaderId: authorId, id: photoId })) {
    return { statusCode: 404, error: COMMENT_PHOTO_NOT_FOUND }
  }

  const uniqueMentionedUserIds = [...new Set(mentionedUserIds)]
  const mentionable = new Set((await readMentionableUsers(db, event, authorId)).users.map(({ id }) => id))
  if (!uniqueMentionedUserIds.every((id) => mentionable.has(id))) return { statusCode: 400, error: CANNOT_MENTION }
  return { mentionedUserIds: uniqueMentionedUserIds }
}

/** Tells the author of the Comment `parent` the new Comment replies to, if any, and each User it mentions. */
async function notifyOfComment(db: Database, comment: Comment, event: Event, parent: { authorId: string } | undefined): Promise<void> {
  if (parent !== undefined) await notifyRepliedTo(db, parent.authorId, comment, event)
  await notifyMentioned(db, comment, event, parent?.authorId)
}

/** Tells the author of the Comment `reply` answers, unless they replied to themselves. */
async function notifyRepliedTo(db: Database, parentAuthorId: string, reply: Comment, event: Event): Promise<void> {
  if (parentAuthorId === reply.author.id) return
  await notify(db, [parentAuthorId], { kind: 'Comment reply', eventId: event.id, text: `${reply.author.displayName} replied to your Comment on ${event.title}` })
}

/** Tells each User the Comment mentions, except the author of the Comment it replies to, whom the reply Notification tells. */
async function notifyMentioned(db: Database, comment: Comment, event: Event, repliedToAuthorId: string | undefined): Promise<void> {
  const mentionedIds = comment.mentions.map(({ id }) => id).filter((id) => id !== repliedToAuthorId)
  await notify(db, mentionedIds, { kind: 'Mention', eventId: event.id, text: `${comment.author.displayName} mentioned you in a Comment on ${event.title}` })
}

/** The live topic of an Event's Activity Feed. */
const activityFeedTopic = (eventId: string) => `event:${eventId}`

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }

const CANNOT_COMMENT: ApiError = { error: 'cannot_comment', message: 'Only Hosts and Going or Maybe Guests can comment' }

const COMMENT_NOT_FOUND: ApiError = { error: 'comment_not_found', message: 'This Comment does not exist' }

const COMMENT_PHOTO_NOT_FOUND: ApiError = { error: 'comment_photo_not_found', message: 'This Comment Photo does not exist' }

const CANNOT_MENTION: ApiError = { error: 'cannot_mention', message: 'Mention only the Event\'s Hosts and the Guests you can see' }

const REPLY_TO_REPLY: ApiError = { error: 'reply_to_reply', message: 'Replies are one level deep: reply to the Comment instead' }
