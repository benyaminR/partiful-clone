import { z } from 'zod'
import { LINK_SCHEME } from './events.ts'
import { guestSchema } from './rsvps.ts'

/** The deep link that opens an Event's Photo Album in the app, e.g. `partiful-clone://album/{id}` (ADR-0005). */
export const albumLink = (eventId: string): string => `${LINK_SCHEME}://album/${eventId}`

/** A photo of an Event's Photo Album, served from `url` on the API. */
export const photoSchema = z.object({
  id: z.uuid(),
  url: z.string(),
  uploader: guestSchema,
  uploadedAt: z.iso.datetime({ offset: true }),
  /** Whether the viewer may delete it: a Host or Cohost any photo, its uploader their own. */
  viewerMayDelete: z.boolean(),
})

export type Photo = z.infer<typeof photoSchema>

/** `GET /events/:id/album`: an Event's Photo Album, newest photo first, with its Album Link. */
export const photoAlbumSchema = z.object({
  eventId: z.uuid(),
  eventTitle: z.string(),
  link: z.string(),
  /** Whether the viewer may upload: a Host, a Cohost or a Going Guest. */
  viewerMayUpload: z.boolean(),
  photos: z.array(photoSchema),
})

export type PhotoAlbum = z.infer<typeof photoAlbumSchema>
