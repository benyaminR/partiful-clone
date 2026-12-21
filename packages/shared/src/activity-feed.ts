import { z } from 'zod'
import { guestSchema } from './rsvps.ts'

/** The most characters a Comment may have. */
export const MAX_COMMENT_LENGTH = 2000

/** `POST /events/:id/comments`: a Comment on the Event's Activity Feed, or a reply to one of its Comments. */
export const commentRequestSchema = z.object({
  text: z.string().trim()
    .min(1, { error: 'Write something to post' })
    .max(MAX_COMMENT_LENGTH, { error: `A Comment is at most ${MAX_COMMENT_LENGTH} characters` }),
  /** The Comment this one replies to. Replies are one level deep: a reply can't be replied to. */
  parentId: z.uuid().optional(),
})

export type CommentRequest = z.input<typeof commentRequestSchema>

/** A Comment on an Event's Activity Feed, or a reply to one. */
export const commentSchema = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  /** The Comment this one replies to; `null` for a Comment that is not a reply. */
  parentId: z.uuid().nullable(),
  author: z.object({ id: z.uuid(), displayName: z.string() }),
  text: z.string(),
  createdAt: z.iso.datetime(),
})

export type Comment = z.infer<typeof commentSchema>

/** A Comment with its replies, earliest first. */
export const commentWithRepliesSchema = commentSchema.extend({
  replies: z.array(commentSchema),
})

export type CommentWithReplies = z.infer<typeof commentWithRepliesSchema>

/** A Photo Post: the Activity Feed post announcing a photo uploaded to the Event's Photo Album. */
export const photoPostSchema = z.object({
  id: z.uuid(),
  kind: z.literal('Photo'),
  author: guestSchema,
  postedAt: z.iso.datetime({ offset: true }),
  photo: z.object({ id: z.uuid(), url: z.string() }),
})

export type PhotoPost = z.infer<typeof photoPostSchema>

/** What an Event Change Post can announce: a change of the Event's date, time or location. */
export const EVENT_CHANGES = ['Date', 'Time', 'Location'] as const

export const eventChangeSchema = z.enum(EVENT_CHANGES)

export type EventChange = z.infer<typeof eventChangeSchema>

/** An Event Change Post: the Activity Feed post announcing a change of a Published Event's date, time or location; its author is the Host or Cohost who made it. */
export const eventChangePostSchema = z.object({
  id: z.uuid(),
  kind: z.literal('Event change'),
  author: guestSchema,
  postedAt: z.iso.datetime({ offset: true }),
  /** What changed, in the order date, time, location. */
  changes: z.array(eventChangeSchema).min(1),
})

export type EventChangePost = z.infer<typeof eventChangePostSchema>

/** A Date Poll Result Post: the Activity Feed post announcing the date a Host or Cohost picked from the Date Poll; its author is who picked it. */
export const datePollResultPostSchema = z.object({
  id: z.uuid(),
  kind: z.literal('Date Poll result'),
  author: guestSchema,
  postedAt: z.iso.datetime({ offset: true }),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime().nullable(),
  /** The zone the Event shows the date in. */
  timezone: z.string(),
})

export type DatePollResultPost = z.infer<typeof datePollResultPostSchema>

/** The changes in words, e.g. `the date, time and location`. */
export function describeEventChanges(changes: readonly EventChange[]): string {
  const words = changes.map((change) => change.toLowerCase())
  const last = words.pop()
  return `the ${words.length === 0 ? last : `${words.join(', ')} and ${last}`}`
}

/**
 * `GET /events/:id/activity-feed`: the Event's Comments in chronological order, each with its replies, whether the
 * viewer may comment (SPEC 2.3: Hosts, Cohosts and Going or Maybe Guests; everyone else reads only), its Photo Posts,
 * Event Change Posts and Date Poll Result Posts, oldest first.
 */
export const activityFeedSchema = z.object({
  comments: z.array(commentWithRepliesSchema),
  viewerCanComment: z.boolean(),
  photoPosts: z.array(photoPostSchema),
  eventChangePosts: z.array(eventChangePostSchema),
  datePollResultPosts: z.array(datePollResultPostSchema),
})

export type ActivityFeed = z.infer<typeof activityFeedSchema>

/** What the Event's live Activity Feed socket sends while the Event page is open. */
export const activityFeedUpdateSchema = z.object({
  kind: z.literal('Comment posted'),
  comment: commentSchema,
})

export type ActivityFeedUpdate = z.infer<typeof activityFeedUpdateSchema>
