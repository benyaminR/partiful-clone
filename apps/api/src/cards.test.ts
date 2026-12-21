import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { cardSchema, cardsSchema, sessionSchema } from '@partiful-clone/shared'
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

const birthdayCard = { title: 'Happy birthday!', message: 'Have a great one', theme: 'Sunset', effect: 'Confetti' }

const createCard = (headers: AuthorizationHeaders, payload: object = birthdayCard) =>
  app.inject({ method: 'POST', url: '/cards', headers, payload })

async function createdCard(headers: AuthorizationHeaders, payload: object = birthdayCard) {
  return cardSchema.parse((await createCard(headers, payload)).json())
}

const viewCard = (headers: AuthorizationHeaders, cardId: string) => app.inject({ method: 'GET', url: `/cards/${cardId}`, headers })

const yourCards = (headers: AuthorizationHeaders) => app.inject({ method: 'GET', url: '/me/cards', headers })

/** The first bytes of a PNG file: enough for the API, which stores images as they come. */
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

const uploadCover = (headers: AuthorizationHeaders, cardId: string, payload: Buffer = PNG_BYTES, contentType = 'image/png') =>
  app.inject({ method: 'PUT', url: `/cards/${cardId}/cover/upload`, headers: { ...headers, 'content-type': contentType }, payload })

describe('POST /cards', () => {
  it('creates the User\'s Card with its title, message, Theme and Effect, and its Card Link', async () => {
    const author = await signUpUser()

    const answer = await createCard(author.headers)

    expect(answer.statusCode).toBe(201)
    const card = cardSchema.parse(answer.json())
    expect(card).toEqual({
      id: card.id,
      title: 'Happy birthday!',
      message: 'Have a great one',
      theme: 'Sunset',
      effect: 'Confetti',
      cover: null,
      link: `partiful-clone://card/${card.id}`,
      author: { id: author.user.id, displayName: author.displayName },
      createdAt: card.createdAt,
    })
  })

  it('rejects a Card without a title', async () => {
    const author = await signUpUser()

    const answer = await createCard(author.headers, { title: '', message: 'Hi' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Give your Card a title' })
  })

  it('needs a signed-in User', async () => {
    const answer = await app.inject({ method: 'POST', url: '/cards', payload: birthdayCard })

    expect(answer.statusCode).toBe(401)
  })
})

describe('GET /cards/:id', () => {
  it('shows the Card to any signed-in User who opens its link', async () => {
    const author = await signUpUser()
    const viewer = await signUpUser()
    const card = await createdCard(author.headers)

    const answer = await viewCard(viewer.headers, card.id)

    expect(answer.statusCode).toBe(200)
    expect(cardSchema.parse(answer.json())).toEqual(card)
  })

  it('has no RSVP', async () => {
    const author = await signUpUser()
    const viewer = await signUpUser()
    const card = await createdCard(author.headers)

    const answer = await app.inject({ method: 'POST', url: `/events/${card.id}/rsvp`, headers: viewer.headers, payload: { guestStatus: 'Going' } })

    expect(answer.statusCode).toBe(404)
  })

  it('answers 404 for a Card that does not exist', async () => {
    const viewer = await signUpUser()

    for (const id of [randomUUID(), 'not-a-card']) {
      const answer = await viewCard(viewer.headers, id)
      expect(answer.statusCode).toBe(404)
      expect(answer.json()).toEqual({ error: 'card_not_found', message: 'This Card does not exist' })
    }
  })
})

describe('GET /me/cards', () => {
  it('lists Your Cards, newest first, and no one else\'s', async () => {
    const author = await signUpUser()
    const other = await signUpUser()
    const first = await createdCard(author.headers, { title: 'Thank you', message: '' })
    const second = await createdCard(author.headers)
    await createdCard(other.headers)

    const answer = await yourCards(author.headers)

    expect(answer.statusCode).toBe(200)
    expect(cardsSchema.parse(answer.json()).cards.map((card) => card.id)).toEqual([second.id, first.id])
  })

  it('is empty for a User without Cards', async () => {
    const user = await signUpUser()

    expect((await yourCards(user.headers)).json()).toEqual({ cards: [] })
  })
})

describe('PUT /cards/:id/cover', () => {
  it('makes a Poster from the library the Card\'s Cover', async () => {
    const author = await signUpUser()
    const card = await createdCard(author.headers)

    const answer = await app.inject({ method: 'PUT', url: `/cards/${card.id}/cover`, headers: author.headers, payload: { posterId: 'birthday-balloons' } })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ id: card.id, cover: { kind: 'Poster', posterId: 'birthday-balloons' } })
    expect((await viewCard(author.headers, card.id)).json()).toMatchObject({ cover: { kind: 'Poster', posterId: 'birthday-balloons' } })
  })

  it('rejects a Poster that is not in the library', async () => {
    const author = await signUpUser()
    const card = await createdCard(author.headers)

    const answer = await app.inject({ method: 'PUT', url: `/cards/${card.id}/cover`, headers: author.headers, payload: { posterId: 'partiful-original' } })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Pick a Poster from the library' })
  })

  it('does not let another User change the Card\'s Cover', async () => {
    const author = await signUpUser()
    const other = await signUpUser()
    const card = await createdCard(author.headers)

    const answer = await app.inject({ method: 'PUT', url: `/cards/${card.id}/cover`, headers: other.headers, payload: { posterId: 'birthday-balloons' } })

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_your_card', message: 'Only the Card\'s author can change it' })
    expect((await viewCard(author.headers, card.id)).json()).toMatchObject({ cover: null })
  })
})

describe('PUT /cards/:id/cover/gif', () => {
  it('makes a GIF from the GIF picker the Card\'s Cover', async () => {
    const author = await signUpUser()
    const card = await createdCard(author.headers)

    const answer = await app.inject({ method: 'PUT', url: `/cards/${card.id}/cover/gif`, headers: author.headers, payload: { gifId: 'l0MYt5jPR6QX5pnqM' } })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({
      cover: { kind: 'Gif', gifId: 'l0MYt5jPR6QX5pnqM', url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' },
    })
  })
})

describe('PUT /cards/:id/cover/upload', () => {
  it('makes the author\'s uploaded image the Card\'s Cover, served by the API', async () => {
    const author = await signUpUser()
    const card = await createdCard(author.headers)

    const answer = await uploadCover(author.headers, card.id)

    expect(answer.statusCode).toBe(200)
    const cover = cardSchema.parse(answer.json()).cover
    expect(cover).toEqual({ kind: 'Upload', url: expect.stringMatching(/^\/covers\//) })
    const image = await app.inject({ method: 'GET', url: (cover as { url: string }).url })
    expect(image.statusCode).toBe(200)
    expect(image.headers['content-type']).toBe('image/png')
    expect(image.rawPayload).toEqual(PNG_BYTES)
  })

  it('replaces an uploaded Cover with a Poster, and stops serving the uploaded image', async () => {
    const author = await signUpUser()
    const card = await createdCard(author.headers)
    const uploaded = cardSchema.parse((await uploadCover(author.headers, card.id)).json()).cover as { url: string }

    await app.inject({ method: 'PUT', url: `/cards/${card.id}/cover`, headers: author.headers, payload: { posterId: 'birthday-balloons' } })

    expect((await app.inject({ method: 'GET', url: uploaded.url })).statusCode).toBe(404)
  })

  it('rejects a file that is not an image', async () => {
    const author = await signUpUser()
    const card = await createdCard(author.headers)

    const answer = await uploadCover(author.headers, card.id, Buffer.from('hello'), 'text/plain')

    expect(answer.statusCode).toBe(415)
  })
})
