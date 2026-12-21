import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { activityFeedSchema, eventSchema, photoAlbumSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { createObjectStorage } from './object-storage.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql, objectStorage: createObjectStorage(inject('objectStorage')) })

afterAll(async () => {
  await app.close()
  await sql.end()
})

type AuthorizationHeaders = Record<string, string>

async function signUpUser() {
  const email = `user-${randomUUID()}@example.com`
  const answer = await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: 'correct-horse', acceptedTerms: true } })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, displayName: email.slice(0, email.indexOf('@')), headers: { authorization: `Bearer ${session.accessToken}` } }
}

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

async function createDraft(headers: AuthorizationHeaders) {
  return eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: rooftop })).json())
}

async function createPublishedEvent(headers: AuthorizationHeaders) {
  const event = await createDraft(headers)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

/** The first bytes of a PNG file: enough for the API, which stores images as they come. */
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

const uploadPhoto = (headers: AuthorizationHeaders, eventId: string, payload: Buffer = PNG_BYTES, contentType = 'image/png') =>
  app.inject({ method: 'POST', url: `/events/${eventId}/album/photos`, headers: { ...headers, 'content-type': contentType }, payload })

const viewAlbum = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/album`, headers })

describe('POST /events/:id/album/photos', () => {
  it('adds the Host\'s photo to the Event\'s Photo Album', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await uploadPhoto(host.headers, event.id)

    expect(answer.statusCode).toBe(201)
    const album = photoAlbumSchema.parse((await viewAlbum(host.headers, event.id)).json())
    expect(album.photos).toEqual([expect.objectContaining({ uploader: { id: host.user.id, displayName: host.displayName } })])
    const image = await app.inject({ method: 'GET', url: album.photos[0]!.url })
    expect(image.statusCode).toBe(200)
    expect(image.headers['content-type']).toBe('image/png')
    expect(image.rawPayload).toEqual(PNG_BYTES)
  })

  it('does not let a Maybe Guest upload', async () => {
    const host = await signUpUser()
    const maybe = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(maybe.headers, event.id, 'Maybe')

    const answer = await uploadPhoto(maybe.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_going', message: 'Only Hosts and Going Guests can upload photos' })
    expect(photoAlbumSchema.parse((await viewAlbum(host.headers, event.id)).json()).photos).toEqual([])
  })

  it('does not let a viewer who is not a Guest upload', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await uploadPhoto(viewer.headers, event.id)

    expect(answer.statusCode).toBe(403)
  })

  it('lets a Going Guest upload', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await uploadPhoto(guest.headers, event.id)

    expect(answer.statusCode).toBe(201)
    const album = photoAlbumSchema.parse((await viewAlbum(host.headers, event.id)).json())
    expect(album.photos.map(({ uploader }) => uploader.id)).toEqual([guest.user.id])
  })

  it('lets a Cohost upload', async () => {
    const host = await signUpUser()
    const cohost = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(cohost.headers, event.id, 'Maybe')
    await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })

    const answer = await uploadPhoto(cohost.headers, event.id)

    expect(answer.statusCode).toBe(201)
  })

  it('rejects a file that is not an image', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await uploadPhoto(host.headers, event.id, Buffer.from('hello'), 'text/plain')

    expect(answer.statusCode).toBe(415)
    expect(answer.json()).toEqual({ error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' })
  })

  it('answers 404 for another Host\'s Draft', async () => {
    const host = await signUpUser()
    const stranger = await signUpUser()
    const event = await createDraft(host.headers)

    const answer = await uploadPhoto(stranger.headers, event.id)

    expect(answer.statusCode).toBe(404)
  })

  it('rejects a request without an access token', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await uploadPhoto({}, event.id)

    expect(answer.statusCode).toBe(401)
  })
})

describe('GET /events/:id/album', () => {
  it('shows the Photo Album and its Album Link to any signed-in User, who may not upload', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await uploadPhoto(host.headers, event.id)
    const viewer = await signUpUser()

    const answer = await viewAlbum(viewer.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(photoAlbumSchema.parse(answer.json())).toMatchObject({
      eventId: event.id,
      eventTitle: 'Rooftop drinks',
      link: `partiful-clone://album/${event.id}`,
      viewerMayUpload: false,
      photos: [{ uploader: { id: host.user.id }, viewerMayDelete: false }],
    })
  })

  it('lists the newest photo first', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const first = await uploadPhoto(host.headers, event.id)
    const second = await uploadPhoto(host.headers, event.id)

    const album = photoAlbumSchema.parse((await viewAlbum(host.headers, event.id)).json())

    expect(album.photos.map(({ id }) => id)).toEqual([second.json<{ id: string }>().id, first.json<{ id: string }>().id])
  })

  it('lets the Host delete every photo and a Going Guest only their own', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')
    await uploadPhoto(host.headers, event.id)
    await uploadPhoto(guest.headers, event.id)

    const ofHost = photoAlbumSchema.parse((await viewAlbum(host.headers, event.id)).json())
    const ofGuest = photoAlbumSchema.parse((await viewAlbum(guest.headers, event.id)).json())

    expect(ofHost.viewerMayUpload).toBe(true)
    expect(ofHost.photos.map(({ viewerMayDelete }) => viewerMayDelete)).toEqual([true, true])
    expect(ofGuest.viewerMayUpload).toBe(true)
    expect(ofGuest.photos.map(({ uploader, viewerMayDelete }) => [uploader.id, viewerMayDelete]))
      .toEqual([[guest.user.id, true], [host.user.id, false]])
  })

  it('answers 404 for another Host\'s Draft', async () => {
    const host = await signUpUser()
    const stranger = await signUpUser()
    const event = await createDraft(host.headers)

    expect((await viewAlbum(stranger.headers, event.id)).statusCode).toBe(404)
  })

  it('rejects a request without an access token', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await viewAlbum({}, event.id)).statusCode).toBe(401)
  })
})

const deletePhoto = (headers: AuthorizationHeaders, eventId: string, photoId: string) =>
  app.inject({ method: 'DELETE', url: `/events/${eventId}/album/photos/${photoId}`, headers })

/** An Event whose Going Guest uploaded a photo. */
async function createEventWithGuestPhoto() {
  const host = await signUpUser()
  const guest = await signUpUser()
  const event = await createPublishedEvent(host.headers)
  await rsvp(guest.headers, event.id, 'Going')
  const photo = (await uploadPhoto(guest.headers, event.id)).json<{ id: string, url: string }>()
  return { host, guest, event, photo }
}

describe('DELETE /events/:id/album/photos/:photoId', () => {
  it('lets the Host delete a Guest\'s photo, removing it and its image', async () => {
    const { host, event, photo } = await createEventWithGuestPhoto()

    const answer = await deletePhoto(host.headers, event.id, photo.id)

    expect(answer.statusCode).toBe(204)
    expect(photoAlbumSchema.parse((await viewAlbum(host.headers, event.id)).json()).photos).toEqual([])
    expect((await app.inject({ method: 'GET', url: photo.url })).statusCode).toBe(404)
  })

  it('lets a Cohost delete a Guest\'s photo', async () => {
    const { host, event, photo } = await createEventWithGuestPhoto()
    const cohost = await signUpUser()
    await rsvp(cohost.headers, event.id, 'Maybe')
    await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })

    expect((await deletePhoto(cohost.headers, event.id, photo.id)).statusCode).toBe(204)
  })

  it('lets the uploader delete their own photo', async () => {
    const { guest, event, photo } = await createEventWithGuestPhoto()

    expect((await deletePhoto(guest.headers, event.id, photo.id)).statusCode).toBe(204)
  })

  it('does not let a Going Guest delete another Guest\'s photo', async () => {
    const { host, event, photo } = await createEventWithGuestPhoto()
    const other = await signUpUser()
    await rsvp(other.headers, event.id, 'Going')

    const answer = await deletePhoto(other.headers, event.id, photo.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_your_photo', message: 'Only Hosts and the uploader can delete this photo' })
    expect(photoAlbumSchema.parse((await viewAlbum(host.headers, event.id)).json()).photos).toHaveLength(1)
  })

  it('answers 404 for a photo of another Event', async () => {
    const { host, photo } = await createEventWithGuestPhoto()
    const otherEvent = await createPublishedEvent(host.headers)

    const answer = await deletePhoto(host.headers, otherEvent.id, photo.id)

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'photo_not_found', message: 'This photo does not exist' })
  })
})

const viewActivityFeed = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/activity-feed`, headers })

describe('GET /events/:id/activity-feed', () => {
  it('posts each uploaded photo to the Activity Feed, oldest first', async () => {
    const { host, guest, event, photo } = await createEventWithGuestPhoto()
    const hostPhoto = (await uploadPhoto(host.headers, event.id)).json<{ id: string, url: string }>()
    const viewer = await signUpUser()

    const answer = await viewActivityFeed(viewer.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(activityFeedSchema.parse(answer.json()).photoPosts).toEqual([
      expect.objectContaining({ kind: 'Photo', author: { id: guest.user.id, displayName: guest.displayName }, photo: { id: photo.id, url: photo.url } }),
      expect.objectContaining({ kind: 'Photo', author: { id: host.user.id, displayName: host.displayName }, photo: { id: hostPhoto.id, url: hostPhoto.url } }),
    ])
  })

  it('takes a deleted photo\'s Photo Post off the Activity Feed', async () => {
    const { host, event, photo } = await createEventWithGuestPhoto()

    await deletePhoto(host.headers, event.id, photo.id)

    expect(activityFeedSchema.parse((await viewActivityFeed(host.headers, event.id)).json()).photoPosts).toEqual([])
  })

  it('answers 404 for another Host\'s Draft', async () => {
    const host = await signUpUser()
    const stranger = await signUpUser()
    const event = await createDraft(host.headers)

    expect((await viewActivityFeed(stranger.headers, event.id)).statusCode).toBe(404)
  })
})

describe('DELETE /events/:id', () => {
  it('deletes the images of the Event\'s Photo Album', async () => {
    const { host, event, photo } = await createEventWithGuestPhoto()

    await app.inject({ method: 'DELETE', url: `/events/${event.id}`, headers: host.headers })

    expect((await app.inject({ method: 'GET', url: photo.url })).statusCode).toBe(404)
  })
})
