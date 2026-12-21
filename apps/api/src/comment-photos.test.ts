import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { activityFeedSchema, commentPhotoSchema, commentSchema, eventSchema, sessionSchema, type GuestStatus } from '@partiful-clone/shared'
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
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `user-${randomUUID()}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, headers: { authorization: `Bearer ${session.accessToken}` } }
}

async function createPublishedEvent(headers: AuthorizationHeaders) {
  const payload = { title: 'Rooftop drinks', startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), timezone: 'America/New_York' }
  const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload })).json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

async function signUpGuest(eventId: string, guestStatus: GuestStatus) {
  const guest = await signUpUser()
  await app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers: guest.headers, payload: { guestStatus } })
  return guest
}

/** The first bytes of a PNG file: enough for the API, which stores images as they come. */
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

const uploadCommentPhoto = (headers: AuthorizationHeaders, eventId: string, payload: Buffer = PNG_BYTES, contentType = 'image/png') =>
  app.inject({ method: 'POST', url: `/events/${eventId}/comment-photos`, headers: { ...headers, 'content-type': contentType }, payload })

const postComment = (headers: AuthorizationHeaders, eventId: string, payload: object) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/comments`, headers, payload })

describe('POST /events/:id/comment-photos', () => {
  it('stores a Going Guest\'s photo, which their Comment then shows on the Activity Feed', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    const uploaded = await uploadCommentPhoto(guest.headers, event.id)

    expect(uploaded.statusCode).toBe(201)
    const photo = commentPhotoSchema.parse(uploaded.json())
    const answer = await postComment(guest.headers, event.id, { text: 'The view!', photoId: photo.id })
    expect(answer.statusCode).toBe(201)
    const comment = commentSchema.parse(answer.json())
    expect(comment).toMatchObject({ text: 'The view!', photo: { url: photo.url }, gif: null })
    const feed = activityFeedSchema.parse((await app.inject({ method: 'GET', url: `/events/${event.id}/activity-feed`, headers: host.headers })).json())
    expect(feed.comments).toEqual([{ ...comment, replies: [] }])

    const image = await app.inject({ method: 'GET', url: photo.url })
    expect(image.statusCode).toBe(200)
    expect(image.headers['content-type']).toBe('image/png')
    expect(image.rawPayload.equals(PNG_BYTES)).toBe(true)
  })

  it('posts a Comment of only a Comment Photo', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const photo = commentPhotoSchema.parse((await uploadCommentPhoto(host.headers, event.id)).json())

    const answer = await postComment(host.headers, event.id, { photoId: photo.id })

    expect(answer.statusCode).toBe(201)
    expect(answer.json()).toMatchObject({ text: '', photo: { url: photo.url } })
  })

  it('does not let a User who can\'t comment upload a Comment Photo', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const cantGo = await signUpGuest(event.id, 'Can\'t Go')

    const answer = await uploadCommentPhoto(cantGo.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'cannot_comment', message: 'Only Hosts and Going or Maybe Guests can comment' })
  })

  it('refuses a file that is not an image', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await uploadCommentPhoto(host.headers, event.id, Buffer.from('hello'), 'text/plain')

    expect(answer.statusCode).toBe(415)
    expect(answer.json()).toEqual({ error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' })
  })

  it('refuses a Comment Photo someone else uploaded, or one uploaded to another Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const otherEvent = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')
    const hostsPhoto = commentPhotoSchema.parse((await uploadCommentPhoto(host.headers, event.id)).json())
    const elsewhere = commentPhotoSchema.parse((await uploadCommentPhoto(host.headers, otherEvent.id)).json())

    for (const [headers, photoId] of [[guest.headers, hostsPhoto.id], [host.headers, elsewhere.id], [host.headers, randomUUID()]] as const) {
      const answer = await postComment(headers, event.id, { text: 'Look', photoId })
      expect(answer.statusCode).toBe(404)
      expect(answer.json()).toEqual({ error: 'comment_photo_not_found', message: 'This Comment Photo does not exist' })
    }
  })

  it('refuses a Comment Photo another Comment already has', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const photo = commentPhotoSchema.parse((await uploadCommentPhoto(host.headers, event.id)).json())
    await postComment(host.headers, event.id, { photoId: photo.id })

    const answer = await postComment(host.headers, event.id, { text: 'Again', photoId: photo.id })

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'comment_photo_not_found', message: 'This Comment Photo does not exist' })
  })

  it('deletes the Event\'s Comment Photos with the Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const photo = commentPhotoSchema.parse((await uploadCommentPhoto(host.headers, event.id)).json())
    await postComment(host.headers, event.id, { photoId: photo.id })

    await app.inject({ method: 'DELETE', url: `/events/${event.id}`, headers: host.headers })

    const image = await app.inject({ method: 'GET', url: photo.url })
    expect(image.statusCode).toBe(404)
    expect(image.json()).toEqual({ error: 'comment_photo_not_found', message: 'This Comment Photo does not exist' })
  })

  it('rejects a request without an access token', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await uploadCommentPhoto({}, event.id)).statusCode).toBe(401)
  })
})
