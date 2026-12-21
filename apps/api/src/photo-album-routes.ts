import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { and, desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { albumLink, type ApiError, type Event, type Photo, type PhotoAlbum, type SessionUser } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { findVisibleEvent } from './event-routes.ts'
import { displayNameOf, readGuest } from './guests.ts'
import { IMAGE_CONTENT_TYPES } from './images.ts'
import type { ObjectStorage } from './object-storage.ts'
import { photoStorageKey, photoUrl } from './photo-album.ts'
import { feedPosts, photos, users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

/** Upload photos to an Event's Photo Album, view it, and serve its photos. */
export function registerPhotoAlbumRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string, objectStorage: ObjectStorage): void {
  app.post<{ Params: { id: string } }>('/events/:id/album/photos', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (!await mayUpload(db, event, user)) return reply.code(403).send(NOT_GOING)

    const contentType = request.headers['content-type']?.split(';')[0]?.trim() ?? ''
    if (!IMAGE_CONTENT_TYPES.includes(contentType) || !Buffer.isBuffer(request.body)) {
      return reply.code(415).send({ error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' } satisfies ApiError)
    }

    const storageKey = randomUUID()
    await objectStorage.putObject(photoStorageKey(storageKey), request.body, contentType)
    // One transaction, so every photo comes with its Photo Post on the Activity Feed.
    const photo = await db.transaction(async (tx) => {
      const [inserted] = await tx.insert(photos).values({ eventId: event.id, uploaderId: user.id, storageKey }).returning()
      await tx.insert(feedPosts).values({ eventId: event.id, authorId: user.id, kind: 'Photo', photoId: inserted!.id })
      return inserted
    })
    return reply.code(201).send(toPhoto(photo!, user.email, event, user))
  })

  app.get<{ Params: { id: string } }>('/events/:id/album', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)

    const rows = await db.select({ photo: photos, uploaderEmail: users.email }).from(photos)
      .innerJoin(users, eq(users.id, photos.uploaderId))
      .where(eq(photos.eventId, event.id))
      .orderBy(desc(photos.createdAt))
    return {
      eventId: event.id,
      eventTitle: event.title,
      link: albumLink(event.id),
      viewerMayUpload: await mayUpload(db, event, user),
      photos: rows.map(({ photo, uploaderEmail }) => toPhoto(photo, uploaderEmail, event, user)),
    } satisfies PhotoAlbum
  })

  app.delete<{ Params: { id: string, photoId: string } }>('/events/:id/album/photos/:photoId', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)

    const photoId = z.uuid().safeParse(request.params.photoId)
    const [photo] = photoId.success
      ? await db.select().from(photos).where(and(eq(photos.id, photoId.data), eq(photos.eventId, event.id)))
      : []
    if (photo === undefined) return reply.code(404).send(PHOTO_NOT_FOUND)
    if (!mayDelete(photo, event, user)) return reply.code(403).send(NOT_YOUR_PHOTO)

    // Its Photo Post on the Activity Feed goes with it (`on delete cascade`).
    await db.delete(photos).where(eq(photos.id, photo.id))
    await objectStorage.deleteObject(photoStorageKey(photo.storageKey))
    return reply.code(204).send()
  })

  app.get<{ Params: { key: string } }>('/photos/:key', async (request, reply) => {
    const key = z.uuid().safeParse(request.params.key)
    const image = key.success ? await objectStorage.readObject(photoStorageKey(key.data)) : undefined
    if (image === undefined) return reply.code(404).send(PHOTO_NOT_FOUND)
    return reply.type(image.contentType).header('cache-control', 'public, max-age=31536000, immutable').send(Buffer.from(image.body))
  })
}

function toPhoto(photo: typeof photos.$inferSelect, uploaderEmail: string, event: Event, viewer: SessionUser): Photo {
  return {
    id: photo.id,
    url: photoUrl(photo.storageKey),
    uploader: { id: photo.uploaderId, displayName: displayNameOf(uploaderEmail) },
    uploadedAt: photo.createdAt.toISOString(),
    viewerMayDelete: mayDelete(photo, event, viewer),
  }
}

/** Whether `viewer` may delete the photo: a Host or Cohost any photo, its uploader their own (SPEC 2.3). */
const mayDelete = (photo: typeof photos.$inferSelect, event: Event, viewer: SessionUser): boolean =>
  event.viewerRole !== null || photo.uploaderId === viewer.id

/** Whether `viewer` may upload to the Event's Photo Album: its Host, a Cohost or a Going Guest (SPEC 2.3). */
async function mayUpload(db: Database, event: Event, viewer: SessionUser): Promise<boolean> {
  if (event.viewerRole !== null) return true
  return (await readGuest(db, event.id, viewer.id))?.status === 'Going'
}

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }
const NOT_GOING: ApiError = { error: 'not_going', message: 'Only Hosts and Going Guests can upload photos' }
const NOT_YOUR_PHOTO: ApiError = { error: 'not_your_photo', message: 'Only Hosts and the uploader can delete this photo' }
const PHOTO_NOT_FOUND: ApiError = { error: 'photo_not_found', message: 'This photo does not exist' }
const EVENT_NOT_FOUND: ApiError = { error: 'event_not_found', message: 'This Event does not exist' }
