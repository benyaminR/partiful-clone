import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { createObjectStorage } from './object-storage.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql, objectStorage: createObjectStorage(inject('objectStorage')) })

afterAll(async () => {
  await app.close()
  await sql.end()
})

async function signUpUser() {
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `user-${randomUUID()}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, headers: { authorization: `Bearer ${session.accessToken}` } }
}

type AuthorizationHeaders = Record<string, string>

async function createDraft(headers: AuthorizationHeaders) {
  const answer = await app.inject({
    method: 'POST',
    url: '/events',
    headers,
    payload: { title: 'Ada\'s birthday', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' },
  })
  return eventSchema.parse(answer.json())
}

const pickPoster = (headers: AuthorizationHeaders, eventId: string, posterId: string) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/cover`, headers, payload: { posterId } })

/** The first bytes of a PNG file: enough for the API, which stores images as they come. */
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 5, 6, 7])

const uploadCover = (headers: AuthorizationHeaders, eventId: string, payload: Buffer, contentType = 'image/png') =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/cover/upload`, headers: { ...headers, 'content-type': contentType }, payload })

describe('PUT /events/:id/cover', () => {
  it('makes a Poster from the library the Event\'s Cover', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)

    const answer = await pickPoster(host.headers, event.id, 'birthday-balloons')

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ id: event.id, cover: { kind: 'Poster', posterId: 'birthday-balloons' } })
    const viewed = await app.inject({ method: 'GET', url: `/events/${event.id}`, headers: host.headers })
    expect(viewed.json()).toMatchObject({ cover: { kind: 'Poster', posterId: 'birthday-balloons' } })
  })

  it('shows the Cover on the Event in Hosting', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)
    await pickPoster(host.headers, event.id, 'holiday-snowfall')

    const hosting = await app.inject({ method: 'GET', url: '/home/hosting', headers: host.headers })

    expect(hosting.json()).toEqual({ events: [expect.objectContaining({ id: event.id, cover: { kind: 'Poster', posterId: 'holiday-snowfall' } })] })
  })

  it('starts a new Event without a Cover', async () => {
    const host = await signUpUser()

    const event = await createDraft(host.headers)

    expect(event.cover).toBeNull()
  })

  it('rejects a Poster that is not in the library', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)

    const answer = await pickPoster(host.headers, event.id, 'partiful-original')

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Pick a Poster from the library' })
  })

  it('replaces an uploaded Cover with a Poster', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)
    const { cover } = (await uploadCover(host.headers, event.id, PNG_BYTES)).json<{ cover: { url: string } }>()

    const answer = await pickPoster(host.headers, event.id, 'outdoors-sunset')

    expect(answer.json()).toMatchObject({ cover: { kind: 'Poster', posterId: 'outdoors-sunset' } })
    expect((await app.inject({ method: 'GET', url: cover.url })).statusCode).toBe(404)
  })

  it('does not let another User change the Cover', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)
    await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers: host.headers })
    const guest = await signUpUser()

    const answer = await pickPoster(guest.headers, event.id, 'birthday-balloons')

    expect(answer.statusCode).toBe(404)
    expect((await app.inject({ method: 'GET', url: `/events/${event.id}`, headers: host.headers })).json()).toMatchObject({ cover: null })
  })

  it('rejects a request without an access token', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)

    const answer = await pickPoster({}, event.id, 'birthday-balloons')

    expect(answer.statusCode).toBe(401)
  })
})

describe('PUT /events/:id/cover/upload', () => {
  it('stores the image in object storage and makes it the Event\'s Cover', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)

    const answer = await uploadCover(host.headers, event.id, PNG_BYTES)

    expect(answer.statusCode).toBe(200)
    const { cover } = answer.json<{ cover: { kind: string, url: string } }>()
    expect(cover.kind).toBe('Upload')
    expect(cover.url).toMatch(/^\/covers\//)
    const image = await app.inject({ method: 'GET', url: cover.url })
    expect(image.statusCode).toBe(200)
    expect(image.headers['content-type']).toBe('image/png')
    expect(image.rawPayload).toEqual(PNG_BYTES)
  })

  it('replaces an earlier upload with a new one', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)
    const first = (await uploadCover(host.headers, event.id, PNG_BYTES)).json<{ cover: { url: string } }>()

    const second = (await uploadCover(host.headers, event.id, JPEG_BYTES, 'image/jpeg')).json<{ cover: { url: string } }>()

    expect(second.cover.url).not.toBe(first.cover.url)
    expect((await app.inject({ method: 'GET', url: second.cover.url })).rawPayload).toEqual(JPEG_BYTES)
    expect((await app.inject({ method: 'GET', url: first.cover.url })).statusCode).toBe(404)
  })

  it('rejects a file that is not an image', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)

    const answer = await uploadCover(host.headers, event.id, Buffer.from('hello'), 'text/plain')

    expect(answer.statusCode).toBe(415)
    expect(answer.json()).toEqual({ error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' })
  })

  it('does not let another User upload a Cover', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)
    const stranger = await signUpUser()

    const answer = await uploadCover(stranger.headers, event.id, PNG_BYTES)

    expect(answer.statusCode).toBe(404)
  })
})

const pickGifCover = (headers: AuthorizationHeaders, eventId: string, gifId: string) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/cover/gif`, headers, payload: { gifId } })

describe('PUT /events/:id/cover/gif', () => {
  it('makes a GIF from the GIF picker the Event\'s Cover', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)

    const answer = await pickGifCover(host.headers, event.id, 'l0MYt5jPR6QX5pnqM')

    expect(answer.statusCode).toBe(200)
    const gifCover = { kind: 'Gif', gifId: 'l0MYt5jPR6QX5pnqM', url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' }
    expect(answer.json()).toMatchObject({ cover: gifCover })
    expect((await app.inject({ method: 'GET', url: `/events/${event.id}`, headers: host.headers })).json()).toMatchObject({ cover: gifCover })
  })

  it('replaces an uploaded Cover with a GIF, and a GIF with a Poster', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)
    const { cover } = (await uploadCover(host.headers, event.id, PNG_BYTES)).json<{ cover: { url: string } }>()

    await pickGifCover(host.headers, event.id, 'l0MYt5jPR6QX5pnqM')

    expect((await app.inject({ method: 'GET', url: cover.url })).statusCode).toBe(404)
    expect((await pickPoster(host.headers, event.id, 'outdoors-sunset')).json()).toMatchObject({ cover: { kind: 'Poster', posterId: 'outdoors-sunset' } })
  })

  it('rejects a GIF that is not a Giphy id', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)

    const answer = await pickGifCover(host.headers, event.id, '../secret')

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Pick a GIF from the GIF picker' })
  })

  it('does not let another User change the Cover', async () => {
    const host = await signUpUser()
    const event = await createDraft(host.headers)
    const stranger = await signUpUser()

    expect((await pickGifCover(stranger.headers, event.id, 'l0MYt5jPR6QX5pnqM')).statusCode).toBe(404)
  })
})

describe('GET /covers/:key', () => {
  it('answers 404 for a Cover that does not exist', async () => {
    const answer = await app.inject({ method: 'GET', url: `/covers/${randomUUID()}` })

    expect(answer.statusCode).toBe(404)
  })
})
