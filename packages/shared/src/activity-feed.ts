import { z } from 'zod'
import { gifIdSchema } from './gifs.ts'
import { guestSchema } from './rsvps.ts'

/** The most characters a Comment may have. */
export const MAX_COMMENT_LENGTH = 2000

/** The most Users one Comment may mention. */
export const MAX_MENTIONS = 20

const NOTHING_TO_POST = 'Write something to post'

/**
 * `POST /events/:id/comments`: a Comment on the Event's Activity Feed, or a reply to one of its Comments. It has text,
 * a GIF, a Comment Photo, or any of them.
 */
export const commentRequestSchema = z.object({
  text: z.string().trim()
    .max(MAX_COMMENT_LENGTH, { error: `A Comment is at most ${MAX_COMMENT_LENGTH} characters` })
    .default(''),
  /** The Comment this one replies to. Replies are one level deep: a reply can't be replied to. */
  parentId: z.uuid().optional(),
  /** A GIF from the GIF picker. */
  gifId: gifIdSchema.optional(),
  /** A Comment Photo the author uploaded to the Event (`POST /events/:id/comment-photos`). */
  photoId: z.uuid().optional(),
  /** The Users the text @mentions: the Event's Hosts and the Guests its Guest List shows the author. */
  mentionedUserIds: z.array(z.uuid()).max(MAX_MENTIONS, { error: `A Comment mentions at most ${MAX_MENTIONS} Users` }).optional(),
}).refine(({ text, gifId, photoId }) => text !== '' || gifId !== undefined || photoId !== undefined, { error: NOTHING_TO_POST, path: ['text'] })

export type CommentRequest = z.input<typeof commentRequestSchema>

/** A Comment on an Event's Activity Feed, or a reply to one. */
export const commentSchema = z.object({
  id: z.uuid(),
  eventId: z.uuid(),
  /** The Comment this one replies to; `null` for a Comment that is not a reply. */
  parentId: z.uuid().nullable(),
  author: z.object({ id: z.uuid(), displayName: z.string() }),
  /** Empty for a Comment of only a GIF or a Comment Photo. */
  text: z.string(),
  gif: z.object({ id: z.string(), url: z.url() }).nullable(),
  /** The Comment Photo, served from `url` on the API. */
  photo: z.object({ url: z.string() }).nullable(),
  /** The Users the Comment mentions, each notified. */
  mentions: z.array(z.object({ id: z.uuid(), displayName: z.string() })),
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
 * Who a Host or Cohost can send a Blast to: the Guests of a Guest Status, or All of them (every Guest but the Pending
 * and Declined ones, whom the Event has not let in).
 */
export const BLAST_RECIPIENT_CHOICES = ['Going', 'Maybe', 'Invited', 'Waitlisted', 'All'] as const

export const blastRecipientChoiceSchema = z.enum(BLAST_RECIPIENT_CHOICES)

export type BlastRecipientChoice = z.infer<typeof blastRecipientChoiceSchema>

/**
 * A Blast as its Activity Feed post, pinned above the Comments and seen only by its recipients and the Event's Hosts
 * and Cohosts, with its replies, earliest first.
 */
export const blastSchema = z.object({
  id: z.uuid(),
  kind: z.literal('Blast'),
  eventId: z.uuid(),
  author: z.object({ id: z.uuid(), displayName: z.string() }),
  text: z.string(),
  imageUrl: z.string().nullable(),
  recipients: z.array(blastRecipientChoiceSchema),
  /** How many Guests the Blast went to. */
  recipientCount: z.number().int().nonnegative(),
  postedAt: z.iso.datetime(),
  replies: z.array(commentSchema),
})

export type Blast = z.infer<typeof blastSchema>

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
  /** The Blasts the viewer got, newest first, or every Blast for a Host or Cohost: the feed pins them above the Comments. */
  blasts: z.array(blastSchema),
  datePollResultPosts: z.array(datePollResultPostSchema),
})

export type ActivityFeed = z.infer<typeof activityFeedSchema>

/** What the Event's live Activity Feed socket sends while the Event page is open. */
export const activityFeedUpdateSchema = z.object({
  kind: z.literal('Comment posted'),
  comment: commentSchema,
})

export type ActivityFeedUpdate = z.infer<typeof activityFeedUpdateSchema>

/** `POST /events/:id/comment-photos`: a Comment Photo uploaded to the Event, for the uploader's next Comment to show. */
export const commentPhotoSchema = z.object({
  id: z.uuid(),
  /** Where the API serves the image. */
  url: z.string(),
})

export type CommentPhoto = z.infer<typeof commentPhotoSchema>

/** `GET /events/:id/mentionable-users`: whom the viewer may @mention in a Comment: the Event's Hosts and the Guests its Guest List shows them. */
export const mentionableUsersSchema = z.object({
  users: z.array(z.object({ id: z.uuid(), displayName: z.string() })),
})

export type MentionableUsers = z.infer<typeof mentionableUsersSchema>
