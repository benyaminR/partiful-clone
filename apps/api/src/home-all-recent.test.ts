import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventSchema, homeEventsResponseSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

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

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()

async function createEvent(headers: AuthorizationHeaders, details: object = {}) {
  const answer = await app.inject({
    method: 'POST', url: '/events', headers, payload: { title: 'Rooftop drinks', timezone: 'America/New_York', startsAt: hoursFromNow(24), ...details },
  })
  expect(answer.statusCode).toBe(201)
  return eventSchema.parse(answer.json())
}

async function createPublishedEvent(headers: AuthorizationHeaders, details: object = {}, visibility: 'Public' | 'Private' = 'Private') {
  const event = await createEvent(headers, details)
  expect((await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })).statusCode).toBe(200)
  const privacy = { visibility, guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }
  expect((await app.inject({ method: 'PUT', url: `/events/${event.id}/display-and-privacy`, headers, payload: privacy })).statusCode).toBe(200)
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, status: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus: status } })

const viewEvent = async (headers: AuthorizationHeaders, eventId: string) =>
  expect((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).statusCode).toBe(200)

const titlesOf = async (headers: AuthorizationHeaders, tab: string) => {
  const answer = await app.inject({ method: 'GET', url: `/home/${tab}`, headers })
  expect(answer.statusCode).toBe(200)
  return homeEventsResponseSchema.parse(answer.json()).events.map(({ title }) => title)
}

describe('GET /home/all', () => {
  it('lists the Events of every tab except Past once each, soonest first, Drafts included', async () => {
    const host = await createHostWithEvents()
    const viewer = host.viewer

    expect(await titlesOf(viewer.headers, 'all')).toEqual(['Earlier', 'Going', 'Invited', 'Interested', 'Following', 'Hosted', 'Draft'])
  })

  it('leaves out Past Events and Events of no tab', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const past = await createPublishedEvent(viewer.headers, { title: 'Past', startsAt: hoursFromNow(-30), endsAt: hoursFromNow(-28) })
    const unrelated = await createPublishedEvent(host.headers, { title: 'Unrelated' }, 'Public')
    expect(past.id).not.toBe(unrelated.id)

    expect(await titlesOf(viewer.headers, 'all')).toEqual([])
  })

  it('lists an Event that is on two tabs only once', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers, { title: 'Twice' }, 'Public')
    expect((await app.inject({ method: 'PUT', url: `/events/${event.id}/interested`, headers: viewer.headers })).statusCode).toBe(200)
    expect((await rsvp(viewer.headers, event.id, 'Going')).statusCode).toBe(200)

    expect(await titlesOf(viewer.headers, 'all')).toEqual(['Twice'])
  })

  it('rejects a signed-out request', async () => {
    expect((await app.inject({ method: 'GET', url: '/home/all' })).statusCode).toBe(401)
  })
})

async function createHostWithEvents() {
  const host = await signUpUser()
  const viewer = await signUpUser()
  const earlier = await createPublishedEvent((await signUpUser()).headers, { title: 'Earlier', startsAt: hoursFromNow(5) })
  expect((await rsvp(host.headers, earlier.id, 'Going')).statusCode).toBe(200)
  expect((await rsvp(viewer.headers, earlier.id, 'Going')).statusCode).toBe(200)
  const going = await createPublishedEvent(host.headers, { title: 'Going', startsAt: hoursFromNow(10) })
  expect((await rsvp(viewer.headers, going.id, 'Going')).statusCode).toBe(200)
  const invited = await createPublishedEvent(host.headers, { title: 'Invited', startsAt: hoursFromNow(20) })
  expect((await app.inject({ method: 'POST', url: `/events/${invited.id}/invites`, headers: host.headers, payload: { userIds: [viewer.user.id] } })).statusCode).toBeLessThan(300)
  const interested = await createPublishedEvent(host.headers, { title: 'Interested', startsAt: hoursFromNow(30) }, 'Public')
  expect((await app.inject({ method: 'PUT', url: `/events/${interested.id}/interested`, headers: viewer.headers })).statusCode).toBe(200)
  const followed = await signUpUser()
  expect((await app.inject({ method: 'PUT', url: `/users/${followed.user.id}/follow`, headers: viewer.headers })).statusCode).toBeLessThan(300)
  await createPublishedEvent(followed.headers, { title: 'Following', startsAt: hoursFromNow(40) }, 'Public')
  await createPublishedEvent(viewer.headers, { title: 'Hosted', startsAt: hoursFromNow(50) })
  await createEvent(viewer.headers, { title: 'Draft', startsAt: hoursFromNow(60) })
  return { viewer }
}

describe('GET /home/recently-viewed', () => {
  it('lists the Events the viewer opened, most recently viewed first, each once', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const first = await createPublishedEvent(host.headers, { title: 'First' })
    const second = await createPublishedEvent(host.headers, { title: 'Second' })
    await createPublishedEvent(host.headers, { title: 'Never opened' })
    await viewEvent(viewer.headers, first.id)
    await viewEvent(viewer.headers, second.id)
    await viewEvent(viewer.headers, first.id)

    expect(await titlesOf(viewer.headers, 'recently-viewed')).toEqual(['First', 'Second'])
  })

  it('keeps each User\'s views to themselves', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const other = await signUpUser()
    const event = await createPublishedEvent(host.headers, { title: 'Seen' })
    await viewEvent(viewer.headers, event.id)

    expect(await titlesOf(other.headers, 'recently-viewed')).toEqual([])
  })

  it('leaves out an Event once it is Past or Cancelled', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const past = await createPublishedEvent(host.headers, { title: 'Past', startsAt: hoursFromNow(-30), endsAt: hoursFromNow(-28) })
    const cancelled = await createPublishedEvent(host.headers, { title: 'Cancelled' })
    await viewEvent(viewer.headers, past.id)
    await viewEvent(viewer.headers, cancelled.id)
    expect((await app.inject({ method: 'POST', url: `/events/${cancelled.id}/cancel`, headers: host.headers })).statusCode).toBe(200)

    expect(await titlesOf(viewer.headers, 'recently-viewed')).toEqual([])
  })

  it('rejects a signed-out request', async () => {
    expect((await app.inject({ method: 'GET', url: '/home/recently-viewed' })).statusCode).toBe(401)
  })
})
