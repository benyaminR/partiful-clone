import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

async function signUpHost() {
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `host-${randomUUID()}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  return { authorization: `Bearer ${sessionSchema.parse(answer.json()).accessToken}` }
}

const birthday = {
  title: 'Ada\'s birthday',
  startsAt: '2027-01-15T19:00:00-05:00',
  endsAt: '2027-01-15T23:30:00-05:00',
  timezone: 'America/New_York',
  locationText: 'Ada\'s place, Brooklyn',
}

async function createEvent(payload: object = birthday, { publish = true } = {}) {
  const headers = await signUpHost()
  const created = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload })).json())
  if (publish) await app.inject({ method: 'POST', url: `/events/${created.id}/publish`, headers })
  return created.id
}

const openPreviewPage = (id: string) => app.inject({ method: 'GET', url: `/e/${id}`, headers: { host: 'localhost:4000' } })

describe('GET /e/:id (Event Preview Page)', () => {
  it('answers HTML without a signed-in User', async () => {
    const id = await createEvent()

    const answer = await openPreviewPage(id)

    expect(answer.statusCode).toBe(200)
    expect(answer.headers['content-type']).toMatch(/^text\/html/)
  })

  it('shows the Event\'s title and date, in its timezone, with OG tags', async () => {
    const id = await createEvent()

    const html = (await openPreviewPage(id)).body

    expect(html).toContain('<meta property="og:title" content="Ada&#39;s birthday">')
    expect(html).toContain('<meta property="og:description" content="Fri, Jan 15, 2027 · 7:00 PM – 11:30 PM EST · Ada&#39;s place, Brooklyn">')
    expect(html).toContain('<meta property="og:type" content="website">')
    expect(html).toContain(`<meta property="og:url" content="http://localhost:4000/e/${id}">`)
    expect(html).toContain('<h1>Ada&#39;s birthday</h1>')
    expect(html).toContain('Fri, Jan 15, 2027 · 7:00 PM – 11:30 PM EST')
  })

  it('shows the Event\'s cover and names it as the OG image', async () => {
    const id = await createEvent()

    const html = (await openPreviewPage(id)).body

    expect(html).toContain(`<meta property="og:image" content="http://localhost:4000/e/${id}/cover.svg">`)
    expect(html).toContain(`<img class="cover" src="http://localhost:4000/e/${id}/cover.svg" alt="">`)
  })

  it('serves the cover as an image carrying the Event\'s title', async () => {
    const id = await createEvent()

    const answer = await app.inject({ method: 'GET', url: `/e/${id}/cover.svg` })

    expect(answer.statusCode).toBe(200)
    expect(answer.headers['content-type']).toMatch(/^image\/svg\+xml/)
    expect(answer.body).toContain('Ada&#39;s birthday')
  })

  it('redirects into the app at the Event Link', async () => {
    const id = await createEvent()

    const html = (await openPreviewPage(id)).body

    expect(html).toContain(`<meta http-equiv="refresh" content="0; url=partiful-clone://e/${id}">`)
    expect(html).toContain(`<a class="open" href="partiful-clone://e/${id}">Open in the app</a>`)
  })

  it('escapes the Event\'s text so it cannot inject markup', async () => {
    const id = await createEvent({ ...birthday, title: '<script>alert("hi")</script>' })

    const html = (await openPreviewPage(id)).body

    expect(html).not.toContain('<script>alert')
    expect(html).toContain('&lt;script&gt;alert(&quot;hi&quot;)&lt;/script&gt;')
  })

  it('shows an Event with no end or location by its start alone', async () => {
    const id = await createEvent({ title: 'Picnic', startsAt: '2027-06-01T12:00:00Z', timezone: 'Europe/Berlin' })

    const html = (await openPreviewPage(id)).body

    expect(html).toContain('<meta property="og:description" content="Tue, Jun 1, 2027 · 2:00 PM GMT+2">')
  })

  it('does not reveal a Draft', async () => {
    const id = await createEvent(birthday, { publish: false })

    const [page, cover] = await Promise.all([openPreviewPage(id), app.inject({ method: 'GET', url: `/e/${id}/cover.svg` })])

    expect(page.statusCode).toBe(404)
    expect(page.body).not.toContain('Ada&#39;s birthday')
    expect(cover.statusCode).toBe(404)
  })

  it('answers 404 for an Event that does not exist', async () => {
    const [unknown, malformed] = await Promise.all([openPreviewPage(randomUUID()), openPreviewPage('not-an-id')])

    expect(unknown.statusCode).toBe(404)
    expect(malformed.statusCode).toBe(404)
  })
})
