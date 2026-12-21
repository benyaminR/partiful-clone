import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { createObjectStorage } from './object-storage.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql, objectStorage: createObjectStorage(inject('objectStorage')) })

afterAll(async () => {
  await app.close()
  await sql.end()
})

async function signedUpUser() {
  const email = `user-${randomUUID()}@example.com`
  const answer = await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: 'correct-horse', acceptedTerms: true } })
  const session = sessionSchema.parse(answer.json())
  return { ...session.user, authorization: `Bearer ${session.accessToken}` }
}

const readOwnProfile = (authorization: string) => app.inject({ method: 'GET', url: '/me/profile', headers: { authorization } })

const updateProfile = (authorization: string, payload: object) =>
  app.inject({ method: 'PATCH', url: '/me/profile', headers: { authorization }, payload })

describe('GET /me/profile', () => {
  it('answers a new User with a profile not set up yet', async () => {
    const user = await signedUpUser()

    const answer = await readOwnProfile(user.authorization)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toEqual({
      id: user.id, email: user.email, firstName: null, lastName: null, avatarUrl: null, birthday: null, phone: null,
      joinedAt: expect.any(String),
    })
  })

  it('rejects a request without an access token', async () => {
    const answer = await app.inject({ method: 'GET', url: '/me/profile' })

    expect(answer.statusCode).toBe(401)
    expect(answer.json()).toEqual({ error: 'unauthenticated', message: 'Log in to continue' })
  })
})

describe('PATCH /me/profile', () => {
  it('sets up the profile with name, birthday and a phone number stored as E.164', async () => {
    const user = await signedUpUser()

    const answer = await updateProfile(user.authorization, { firstName: 'Ada', lastName: 'Lovelace', birthday: '1990-03-14', phone: '+1 (212) 555-0100' })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace', birthday: '1990-03-14', phone: '+12125550100' })
    expect((await readOwnProfile(user.authorization)).json()).toMatchObject({
      firstName: 'Ada', lastName: 'Lovelace', birthday: '1990-03-14', phone: '+12125550100',
    })
  })
})

describe('PATCH /me/profile, later', () => {
  it('edits one field and leaves the others as they were', async () => {
    const user = await signedUpUser()
    await updateProfile(user.authorization, { firstName: 'Ada', lastName: 'Lovelace', birthday: '1990-03-14', phone: '+12125550100' })

    const answer = await updateProfile(user.authorization, { lastName: 'King' })

    expect(answer.json()).toMatchObject({ firstName: 'Ada', lastName: 'King', birthday: '1990-03-14', phone: '+12125550100' })
  })

  it('removes the birthday and phone number when set to null', async () => {
    const user = await signedUpUser()
    await updateProfile(user.authorization, { firstName: 'Ada', lastName: 'Lovelace', birthday: '1990-03-14', phone: '+12125550100' })

    const answer = await updateProfile(user.authorization, { birthday: null, phone: null })

    expect(answer.json()).toMatchObject({ firstName: 'Ada', birthday: null, phone: null })
  })

  it('rejects an empty first name', async () => {
    const user = await signedUpUser()

    const answer = await updateProfile(user.authorization, { firstName: ' ', lastName: 'Lovelace' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Enter your first name' })
  })

  it('rejects a phone number without a country code', async () => {
    const user = await signedUpUser()

    const answer = await updateProfile(user.authorization, { phone: '555 0100' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Enter your phone number with its country code, e.g. +1 212 555 0100' })
  })
})

const readUserProfile = (authorization: string, id: string) => app.inject({ method: 'GET', url: `/users/${id}`, headers: { authorization } })

describe('GET /users/:id', () => {
  it('shows another User the birthday month and day, never the year, phone number or email', async () => {
    const ada = await signedUpUser()
    const grace = await signedUpUser()
    await updateProfile(ada.authorization, { firstName: 'Ada', lastName: 'Lovelace', birthday: '1990-03-14', phone: '+12125550100' })

    const answer = await readUserProfile(grace.authorization, ada.id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toEqual({
      id: ada.id, firstName: 'Ada', lastName: 'Lovelace', avatarUrl: null, birthday: { month: 3, day: 14 }, joinedAt: expect.any(String),
      link: `partiful-clone://u/${ada.id}`, followerCount: 0, followingCount: 0, viewerFollows: false, viewerBlocks: false,
    })
    expect(answer.body).not.toContain('1990')
    expect(answer.body).not.toContain('2125550100')
  })

  it('answers 404 for a User that does not exist', async () => {
    const grace = await signedUpUser()

    const answer = await readUserProfile(grace.authorization, randomUUID())

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'user_not_found', message: 'This User does not exist' })
  })

  it('rejects a request without an access token', async () => {
    const ada = await signedUpUser()

    const answer = await app.inject({ method: 'GET', url: `/users/${ada.id}` })

    expect(answer.statusCode).toBe(401)
  })
})

/** The first bytes of a PNG file: enough for the API, which stores photos as they come. */
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

const uploadPhoto = (authorization: string, payload: Buffer, contentType = 'image/png') =>
  app.inject({ method: 'PUT', url: '/me/profile/photo', headers: { authorization, 'content-type': contentType }, payload })

describe('PUT /me/profile/photo', () => {
  it('stores the photo in object storage and shows it as the avatar', async () => {
    const user = await signedUpUser()

    const answer = await uploadPhoto(user.authorization, PNG_BYTES)

    expect(answer.statusCode).toBe(200)
    const { avatarUrl } = answer.json<{ avatarUrl: string }>()
    expect(avatarUrl).toMatch(/^\/avatars\//)
    const avatar = await app.inject({ method: 'GET', url: avatarUrl })
    expect(avatar.statusCode).toBe(200)
    expect(avatar.headers['content-type']).toBe('image/png')
    expect(avatar.rawPayload).toEqual(PNG_BYTES)
  })

  it('shows the avatar on the profile other Users see', async () => {
    const ada = await signedUpUser()
    const grace = await signedUpUser()
    const { avatarUrl } = (await uploadPhoto(ada.authorization, PNG_BYTES)).json<{ avatarUrl: string }>()

    const answer = await readUserProfile(grace.authorization, ada.id)

    expect(answer.json()).toMatchObject({ avatarUrl })
  })

  it('replaces an earlier photo with a new one', async () => {
    const user = await signedUpUser()
    const first = (await uploadPhoto(user.authorization, PNG_BYTES)).json<{ avatarUrl: string }>()
    const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 5, 6, 7])

    const second = (await uploadPhoto(user.authorization, jpegBytes, 'image/jpeg')).json<{ avatarUrl: string }>()

    expect(second.avatarUrl).not.toBe(first.avatarUrl)
    expect((await readOwnProfile(user.authorization)).json()).toMatchObject({ avatarUrl: second.avatarUrl })
    expect((await app.inject({ method: 'GET', url: second.avatarUrl })).rawPayload).toEqual(jpegBytes)
  })

  it('rejects a file that is not an image', async () => {
    const user = await signedUpUser()

    const answer = await uploadPhoto(user.authorization, Buffer.from('hello'), 'text/plain')

    expect(answer.statusCode).toBe(415)
    expect(answer.json()).toEqual({ error: 'unsupported_photo', message: 'Choose a JPEG, PNG, HEIC or WebP photo' })
  })

  it('rejects a request without an access token', async () => {
    const answer = await app.inject({ method: 'PUT', url: '/me/profile/photo', headers: { 'content-type': 'image/png' }, payload: PNG_BYTES })

    expect(answer.statusCode).toBe(401)
  })
})

describe('GET /avatars/:key', () => {
  it('answers 404 for a photo that does not exist', async () => {
    const answer = await app.inject({ method: 'GET', url: `/avatars/${randomUUID()}` })

    expect(answer.statusCode).toBe(404)
  })
})
