import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventSchema, searchResultsSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

type AuthorizationHeaders = Record<string, string>

async function signUpUser(localPart = 'user') {
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `${localPart}-${randomUUID()}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, headers: { authorization: `Bearer ${session.accessToken}` } }
}

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()

async function createPublishedEvent(headers: AuthorizationHeaders, visibility: 'Public' | 'Private', details: object = {}) {
  const created = await app.inject({
    method: 'POST', url: '/events', headers, payload: { title: 'Rooftop drinks', timezone: 'America/New_York', startsAt: hoursFromNow(24), ...details },
  })
  expect(created.statusCode).toBe(201)
  const event = eventSchema.parse(created.json())
  expect((await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })).statusCode).toBe(200)
  const privacy = { visibility, guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }
  expect((await app.inject({ method: 'PUT', url: `/events/${event.id}/display-and-privacy`, headers, payload: privacy })).statusCode).toBe(200)
  return event
}

async function search(headers: AuthorizationHeaders, q: string, tab?: string) {
  const answer = await app.inject({ method: 'GET', url: '/search', headers, query: { q, ...(tab === undefined ? {} : { tab }) } })
  expect(answer.statusCode).toBe(200)
  return searchResultsSchema.parse(answer.json())
}

const goTo = async (headers: AuthorizationHeaders, eventId: string) =>
  expect((await app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus: 'Going' } })).statusCode).toBe(200)

describe('GET /search', () => {
  it('requires a signed-in User and a search text', async () => {
    expect((await app.inject({ method: 'GET', url: '/search', query: { q: 'jazz' } })).statusCode).toBe(401)
    const viewer = await signUpUser()
    expect((await app.inject({ method: 'GET', url: '/search', headers: viewer.headers, query: { q: ' ' } })).statusCode).toBe(400)
  })

  it('matches Public Events by title, description and location, never Private, Draft or Cancelled Events', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const word = `zyx${randomUUID().slice(0, 8)}`
    const byTitle = await createPublishedEvent(host.headers, 'Public', { title: `Jazz ${word}` })
    const byDescription = await createPublishedEvent(host.headers, 'Public', { description: `Bring ${word.toUpperCase()}` })
    const byLocation = await createPublishedEvent(host.headers, 'Public', { locationText: `The ${word} bar` })
    await createPublishedEvent(host.headers, 'Private', { title: `Secret ${word}` })
    await app.inject({ method: 'POST', url: '/events', headers: host.headers, payload: { title: `Draft ${word}`, timezone: 'UTC', startsAt: hoursFromNow(5) } })
    const cancelled = await createPublishedEvent(host.headers, 'Public', { title: `Cancelled ${word}` })
    expect((await app.inject({ method: 'POST', url: `/events/${cancelled.id}/cancel`, headers: host.headers })).statusCode).toBe(200)

    const results = await search(viewer.headers, word, 'Events')

    expect(results.events.map(({ event }) => event.id).sort()).toEqual([byTitle.id, byDescription.id, byLocation.id].sort())
    expect(results.people).toEqual([])
  })

  it('shows whether the viewer starred each Event Interested', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const word = `star${randomUUID().slice(0, 8)}`
    const starred = await createPublishedEvent(host.headers, 'Public', { title: `A ${word}` })
    const unstarred = await createPublishedEvent(host.headers, 'Public', { title: `B ${word}` })
    expect((await app.inject({ method: 'PUT', url: `/events/${starred.id}/interested`, headers: viewer.headers })).statusCode).toBe(200)

    const results = await search(viewer.headers, word)

    expect(results.events.map(({ event, viewerIsInterested }) => [event.id, viewerIsInterested]).sort())
      .toEqual([[starred.id, true], [unstarred.id, false]].sort())
  })

  it('matches Users by name, Mutuals first, with whether the viewer Follows them, and never the viewer', async () => {
    const word = `nm${randomUUID().slice(0, 8)}`
    const viewer = await signUpUser(`${word}-viewer`)
    const stranger = await signUpUser(`${word}-a`)
    const mutual = await signUpUser(`${word}-z`)
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public')
    await goTo(viewer.headers, event.id)
    await goTo(mutual.headers, event.id)
    expect((await app.inject({ method: 'PUT', url: `/users/${stranger.user.id}/follow`, headers: viewer.headers })).statusCode).toBe(200)

    const results = await search(viewer.headers, word, 'People')

    expect(results.events).toEqual([])
    expect(results.people.map(({ id, isMutual, viewerFollows }) => [id, isMutual, viewerFollows])).toEqual([
      [mutual.user.id, true, false],
      [stranger.user.id, false, true],
    ])
  })

  it('matches Users by first and last name', async () => {
    const viewer = await signUpUser()
    const target = await signUpUser()
    const first = `Fn${randomUUID().slice(0, 8)}`
    const patched = await app.inject({ method: 'PATCH', url: '/me/profile', headers: target.headers, payload: { firstName: first, lastName: 'Okonkwo' } })
    expect(patched.statusCode).toBe(200)

    expect((await search(viewer.headers, `${first.toLowerCase()} okon`, 'People')).people.map(({ id }) => id)).toEqual([target.user.id])
  })

  it('hides Blocked Users, and the Events they host, from the Blocker and the Blocker from them', async () => {
    const word = `blk${randomUUID().slice(0, 8)}`
    const blocker = await signUpUser(`${word}-1`)
    const blocked = await signUpUser(`${word}-2`)
    const other = await signUpUser(`${word}-3`)
    await createPublishedEvent(blocked.headers, 'Public', { title: `Party ${word}` })
    await createPublishedEvent(blocker.headers, 'Public', { title: `Gala ${word}` })
    await createPublishedEvent(other.headers, 'Public', { title: `Fete ${word}` })
    expect((await app.inject({ method: 'PUT', url: `/users/${blocked.user.id}/block`, headers: blocker.headers })).statusCode).toBe(204)

    const seenByBlocker = await search(blocker.headers, word)
    const seenByBlocked = await search(blocked.headers, word)

    expect(seenByBlocker.people.map(({ id }) => id)).toEqual([other.user.id])
    expect(seenByBlocker.events.map(({ event }) => event.title).sort()).toEqual([`Fete ${word}`, `Gala ${word}`])
    expect(seenByBlocked.people.map(({ id }) => id)).toEqual([other.user.id])
    expect(seenByBlocked.events.map(({ event }) => event.title).sort()).toEqual([`Fete ${word}`, `Party ${word}`])
  })
})
