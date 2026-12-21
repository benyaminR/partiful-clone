import { z } from 'zod'
import { guestSchema } from './rsvps.ts'

/** A post of an Event's Activity Feed. A Photo Post announces a photo uploaded to the Event's Photo Album. */
export const feedPostSchema = z.discriminatedUnion('kind', [
  z.object({
    id: z.uuid(),
    kind: z.literal('Photo'),
    author: guestSchema,
    postedAt: z.iso.datetime({ offset: true }),
    photo: z.object({ id: z.uuid(), url: z.string() }),
  }),
])

export type FeedPost = z.infer<typeof feedPostSchema>

/** `GET /events/:id/feed`: an Event's Activity Feed, oldest post first. */
export const activityFeedSchema = z.object({
  posts: z.array(feedPostSchema),
})

export type ActivityFeed = z.infer<typeof activityFeedSchema>
