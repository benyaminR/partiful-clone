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
 * viewer may comment (SPEC 2.3: Hosts, Cohosts and Going or Maybe Guests; everyone else reads only), and its Photo Posts,
 * oldest first.
 */
export const activityFeedSchema = z.object({
  comments: z.array(commentWithRepliesSchema),
  viewerCanComment: z.boolean(),
  photoPosts: z.array(photoPostSchema),
  /** The Blasts the viewer got, newest first, or every Blast for a Host or Cohost: the feed pins them above the Comments. */
  blasts: z.array(blastSchema),
})

export type ActivityFeed = z.infer<typeof activityFeedSchema>

/** What the Event's live Activity Feed socket sends while the Event page is open. */
export const activityFeedUpdateSchema = z.object({
  kind: z.literal('Comment posted'),
  comment: commentSchema,
})

export type ActivityFeedUpdate = z.infer<typeof activityFeedUpdateSchema>
