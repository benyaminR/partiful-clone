import { z } from 'zod'
import { MAX_COMMENT_LENGTH, blastRecipientChoiceSchema } from './activity-feed.ts'

/** The most characters a Blast may have: as many as a Comment. */
export const MAX_BLAST_LENGTH = MAX_COMMENT_LENGTH

/** `POST /events/:id/blasts`: a Blast's text, its Blast Recipients and, optionally, an image uploaded for it first. */
export const blastRequestSchema = z.object({
  text: z.string().trim()
    .min(1, { error: 'Write something to send' })
    .max(MAX_BLAST_LENGTH, { error: `A Blast is at most ${MAX_BLAST_LENGTH} characters` }),
  recipients: z.array(blastRecipientChoiceSchema).min(1, { error: 'Pick who gets the Blast' }),
  /** The image `POST /events/:id/blast-images` answered with. */
  imageId: z.uuid().optional(),
})

export type BlastRequest = z.input<typeof blastRequestSchema>

/** `POST /events/:id/blasts/:blastId/replies`: a recipient's, Host's or Cohost's reply to a Blast on the Activity Feed. */
export const blastReplyRequestSchema = z.object({
  text: z.string().trim()
    .min(1, { error: 'Write something to post' })
    .max(MAX_COMMENT_LENGTH, { error: `A Comment is at most ${MAX_COMMENT_LENGTH} characters` }),
})

export type BlastReplyRequest = z.input<typeof blastReplyRequestSchema>

/** `POST /events/:id/blast-images`: the image uploaded for a Blast, to send with it. */
export const blastImageSchema = z.object({ imageId: z.uuid() })

export type BlastImage = z.infer<typeof blastImageSchema>
