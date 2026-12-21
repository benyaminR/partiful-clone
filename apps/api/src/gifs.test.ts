import { randomUUID } from 'node:crypto'
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest'
import { sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { createGiphyGifSearch } from './gif-search.ts'

/** What a fake Giphy was asked, and the answer it gives. */
let giphyRequests: URL[] = []
let giphyAnswer: () => Response

const fakeGiphy: typeof fetch = async (input) => {
  giphyRequests.push(new URL(String(input)))
  return giphyAnswer()
}

const GIPHY_PARTY = {
  data: [{
    id: 'l0MYt5jPR6QX5pnqM',
    images: {
      original: { url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif', width: '480', height: '270' },
      fixed_width: { url: 'https://media2.giphy.com/media/l0MYt5jPR6QX5pnqM/200w.gif', width: '200', height: '113' },
    },
  }],
}

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql, gifSearch: createGiphyGifSearch('test-giphy-key', { fetcher: fakeGiphy }) })
const appWithoutGiphyKey = buildApp({ sql, gifSearch: null })

beforeEach(() => {
  giphyRequests = []
  giphyAnswer = () => Response.json(GIPHY_PARTY)
})

afterAll(async () => {
  await app.close()
  await appWithoutGiphyKey.close()
  await sql.end()
})

async function signUpUser() {
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `user-${randomUUID()}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  const session = sessionSchema.parse(answer.json())
  return { headers: { authorization: `Bearer ${session.accessToken}` } }
}

describe('GET /gifs/picker', () => {
  it('shows the GIF picker when the API has a Giphy key', async () => {
    const user = await signUpUser()

    const answer = await app.inject({ method: 'GET', url: '/gifs/picker', headers: user.headers })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toEqual({ isAvailable: true })
  })

  it('hides the GIF picker when the API has no Giphy key', async () => {
    const user = await signUpUser()

    const answer = await appWithoutGiphyKey.inject({ method: 'GET', url: '/gifs/picker', headers: user.headers })

    expect(answer.json()).toEqual({ isAvailable: false })
  })
})

describe('GET /gifs', () => {
  it('answers Giphy\'s GIFs for the search', async () => {
    const user = await signUpUser()

    const answer = await app.inject({ method: 'GET', url: '/gifs', query: { query: 'party' }, headers: user.headers })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toEqual({
      gifs: [{
        id: 'l0MYt5jPR6QX5pnqM',
        url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif',
        previewUrl: 'https://media2.giphy.com/media/l0MYt5jPR6QX5pnqM/200w.gif',
        width: 200,
        height: 113,
      }],
    })
    expect(giphyRequests).toHaveLength(1)
    expect(giphyRequests[0]!.pathname).toBe('/v1/gifs/search')
    expect(giphyRequests[0]!.searchParams.get('q')).toBe('party')
    expect(giphyRequests[0]!.searchParams.get('api_key')).toBe('test-giphy-key')
  })

  it('answers trending GIFs when there is no search', async () => {
    const user = await signUpUser()

    const answer = await app.inject({ method: 'GET', url: '/gifs', headers: user.headers })

    expect(answer.statusCode).toBe(200)
    expect(giphyRequests[0]!.pathname).toBe('/v1/gifs/trending')
  })

  it('answers 404 when the API has no Giphy key', async () => {
    const user = await signUpUser()

    const answer = await appWithoutGiphyKey.inject({ method: 'GET', url: '/gifs', query: { query: 'party' }, headers: user.headers })

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'gifs_unavailable', message: 'GIFs are unavailable' })
  })

  it('answers 502 when Giphy fails', async () => {
    const user = await signUpUser()
    giphyAnswer = () => new Response('oops', { status: 500 })

    const answer = await app.inject({ method: 'GET', url: '/gifs', query: { query: 'party' }, headers: user.headers })

    expect(answer.statusCode).toBe(502)
    expect(answer.json()).toEqual({ error: 'gif_search_unavailable', message: 'GIFs are unavailable right now. Try again.' })
  })

  it('rejects a request without an access token', async () => {
    const answer = await app.inject({ method: 'GET', url: '/gifs', query: { query: 'party' } })

    expect(answer.statusCode).toBe(401)
  })
})
