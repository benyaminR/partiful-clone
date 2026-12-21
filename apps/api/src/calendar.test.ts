import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { calendarSchema, eventSchema, eventsOnDaySchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { cities, events, guests } from './schema.ts'

const { sql, db } = createDatabase(inject('databaseUrl'))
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

const DAY_MS = 24 * 60 * 60 * 1000
const daysFromNow = (days: number) => new Date(Date.now() + days * DAY_MS)

async function createEvent(headers: AuthorizationHeaders, startsAt: Date, details: { publish?: boolean, visibility?: 'Public' | 'Private', city?: string } = {}) {
  const created = await app.inject({ method: 'POST', url: '/events', headers, payload: { title: 'Rooftop drinks', timezone: 'UTC', startsAt: startsAt.toISOString() } })
  const event = eventSchema.parse(created.json())
  if (details.publish !== false) expect((await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })).statusCode).toBe(200)
  const privacy = { visibility: details.visibility ?? 'Private', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }
  expect((await app.inject({ method: 'PUT', url: `/events/${event.id}/display-and-privacy`, headers, payload: privacy })).statusCode).toBe(200)
  if (details.city !== undefined) await db.update(events).set({ locationCity: details.city }).where(eq(events.id, event.id))
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: 'Going' | 'Maybe') =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

async function readCalendar(headers: AuthorizationHeaders, from: Date, to: Date) {
  const answer = await app.inject({ method: 'GET', url: '/calendar', headers, query: { from: from.toISOString(), to: to.toISOString() } })
  expect(answer.statusCode).toBe(200)
  return calendarSchema.parse(answer.json()).entries
}

describe('GET /calendar', () => {
  it('requires a signed-in User and a range', async () => {
    const viewer = await signUpUser()
    expect((await app.inject({ method: 'GET', url: '/calendar', query: { from: daysFromNow(0).toISOString(), to: daysFromNow(1).toISOString() } })).statusCode).toBe(401)
    expect((await app.inject({ method: 'GET', url: '/calendar', headers: viewer.headers })).statusCode).toBe(400)
  })

  it('lists the viewer\'s Events in the range with the filters each matches, past ones included', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const hosted = await createEvent(viewer.headers, daysFromNow(3), { publish: false })
    const going = await createEvent(host.headers, daysFromNow(4))
    const invited = await createEvent(host.headers, daysFromNow(5))
    const starred = await createEvent(host.headers, daysFromNow(6), { visibility: 'Public' })
    const past = await createEvent(host.headers, daysFromNow(-3))
    const outside = await createEvent(viewer.headers, daysFromNow(40))
    const unrelated = await createEvent(host.headers, daysFromNow(7))
    expect((await rsvp(viewer.headers, going.id, 'Going')).statusCode).toBe(200)
    await db.insert(guests).values({ eventId: past.id, userId: viewer.user.id, status: 'Going' })
    await db.insert(guests).values({ eventId: invited.id, userId: viewer.user.id, status: 'Invited' })
    expect((await app.inject({ method: 'PUT', url: `/events/${starred.id}/interested`, headers: viewer.headers })).statusCode).toBe(200)

    const entries = await readCalendar(viewer.headers, daysFromNow(-10), daysFromNow(30))

    const filtersOf = (id: string) => entries.find(({ event }) => event.id === id)?.filters
    expect(filtersOf(hosted.id)).toEqual(['Hosting'])
    expect(filtersOf(going.id)).toEqual(['Going'])
    expect(filtersOf(invited.id)).toEqual(['Invites'])
    expect(filtersOf(starred.id)).toEqual(['Interested'])
    expect(filtersOf(past.id)).toEqual(['Going'])
    expect(filtersOf(outside.id)).toBeUndefined()
    expect(filtersOf(unrelated.id)).toBeUndefined()
    const starts = entries.map(({ event }) => event.startsAt)
    expect(starts).toEqual([...starts].sort())
  })

  it('leaves out Drafts the viewer does not host and starred Events that are no longer Public', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const draft = await createEvent(host.headers, daysFromNow(3), { publish: false })
    const madePrivate = await createEvent(host.headers, daysFromNow(4), { visibility: 'Public' })
    await db.insert(guests).values({ eventId: draft.id, userId: viewer.user.id, status: 'Invited' })
    expect((await app.inject({ method: 'PUT', url: `/events/${madePrivate.id}/interested`, headers: viewer.headers })).statusCode).toBe(200)
    const privacy = { visibility: 'Private', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }
    expect((await app.inject({ method: 'PUT', url: `/events/${madePrivate.id}/display-and-privacy`, headers: host.headers, payload: privacy })).statusCode).toBe(200)

    const ids = (await readCalendar(viewer.headers, daysFromNow(-1), daysFromNow(10))).map(({ event }) => event.id)

    expect(ids).not.toContain(draft.id)
    expect(ids).not.toContain(madePrivate.id)
  })
})

describe('GET /calendar/day', () => {
  async function createCity() {
    const [city] = await db.insert(cities).values({ name: `City ${randomUUID()}`, latitude: 10, longitude: 10 }).returning()
    return city!
  }
  const dateOf = (instant: Date) => instant.toISOString().slice(0, 10)

  it('requires a signed-in User and a day and City', async () => {
    const viewer = await signUpUser()
    const city = await createCity()
    expect((await app.inject({ method: 'GET', url: '/calendar/day', query: { date: dateOf(daysFromNow(2)), cityId: city.id } })).statusCode).toBe(401)
    expect((await app.inject({ method: 'GET', url: '/calendar/day', headers: viewer.headers, query: { date: 'soon', cityId: city.id } })).statusCode).toBe(400)
    expect((await app.inject({ method: 'GET', url: '/calendar/day', headers: viewer.headers, query: { date: dateOf(daysFromNow(2)), cityId: randomUUID() } })).statusCode).toBe(404)
  })

  it('lists the City\'s Public Events on the day, with whether the viewer starred them', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const city = await createCity()
    const otherCity = await createCity()
    const noon = new Date(`${dateOf(daysFromNow(3))}T12:00:00Z`)
    const shown = await createEvent(host.headers, noon, { visibility: 'Public', city: city.name })
    const nextDay = await createEvent(host.headers, new Date(noon.getTime() + DAY_MS), { visibility: 'Public', city: city.name })
    const elsewhere = await createEvent(host.headers, noon, { visibility: 'Public', city: otherCity.name })
    const privateEvent = await createEvent(host.headers, noon, { visibility: 'Private', city: city.name })
    const draft = await createEvent(host.headers, noon, { publish: false, city: city.name })
    expect((await app.inject({ method: 'PUT', url: `/events/${shown.id}/interested`, headers: viewer.headers })).statusCode).toBe(200)

    const answer = await app.inject({ method: 'GET', url: '/calendar/day', headers: viewer.headers, query: { date: dateOf(noon), cityId: city.id } })

    const listed = eventsOnDaySchema.parse(answer.json()).events
    expect(listed.map(({ event }) => event.id)).toEqual([shown.id])
    expect(listed[0]!.viewerIsInterested).toBe(true)
    const ids = listed.map(({ event }) => event.id)
    for (const hidden of [nextDay, elsewhere, privateEvent, draft]) expect(ids).not.toContain(hidden.id)
  })

  it('lists the Public Events of a past day too', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const city = await createCity()
    const noon = new Date(`${dateOf(daysFromNow(-3))}T12:00:00Z`)
    const past = await createEvent(host.headers, noon, { visibility: 'Public', city: city.name })

    const answer = await app.inject({ method: 'GET', url: '/calendar/day', headers: viewer.headers, query: { date: dateOf(noon), cityId: city.id } })

    expect(eventsOnDaySchema.parse(answer.json()).events.map(({ event }) => event.id)).toEqual([past.id])
  })
})
