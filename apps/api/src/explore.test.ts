import { randomUUID } from 'node:crypto'
import { eq } from 'drizzle-orm'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { citiesSchema, eventSchema, exploreCarouselsSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { cities, collections, events, guests, interests, ticketTiers } from './schema.ts'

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

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()
const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000)

async function createCity(latitude = 10, longitude = 10) {
  const [city] = await db.insert(cities).values({ name: `City ${randomUUID()}`, latitude, longitude }).returning()
  return city!
}

/** A Published Public Event in `cityName`, hosted by `host`. */
async function createPublicEvent(headers: AuthorizationHeaders, cityName: string, details: { title?: string, tags?: string[], hoursFromNow?: number, visibility?: 'Public' | 'Private' } = {}) {
  const created = await app.inject({
    method: 'POST', url: '/events', headers, payload: { title: details.title ?? 'Rooftop drinks', timezone: 'UTC', startsAt: hoursFromNow(details.hoursFromNow ?? 48) },
  })
  const event = eventSchema.parse(created.json())
  expect((await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })).statusCode).toBe(200)
  const privacy = { visibility: details.visibility ?? 'Public', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }
  expect((await app.inject({ method: 'PUT', url: `/events/${event.id}/display-and-privacy`, headers, payload: privacy })).statusCode).toBe(200)
  await db.update(events).set({ locationCity: cityName, tags: details.tags ?? [] }).where(eq(events.id, event.id))
  return event
}

async function explore(headers: AuthorizationHeaders, query: Record<string, string>) {
  const answer = await app.inject({ method: 'GET', url: '/explore', headers, query })
  expect(answer.statusCode).toBe(200)
  return exploreCarouselsSchema.parse(answer.json())
}

describe('GET /explore/cities', () => {
  it('requires a signed-in User and lists the Cities by name', async () => {
    expect((await app.inject({ method: 'GET', url: '/explore/cities' })).statusCode).toBe(401)
    const viewer = await signUpUser()
    const city = await createCity()

    const answer = await app.inject({ method: 'GET', url: '/explore/cities', headers: viewer.headers })

    const { cities: listed } = citiesSchema.parse(answer.json())
    expect(listed.map(({ name }) => name)).toContain(city.name)
    expect(listed.map(({ name }) => name)).toEqual([...listed.map(({ name }) => name)].sort())
  })
})

describe('GET /explore', () => {
  it('requires a signed-in User and a known City or a location', async () => {
    const viewer = await signUpUser()
    const city = await createCity()
    expect((await app.inject({ method: 'GET', url: '/explore', query: { cityId: city.id } })).statusCode).toBe(401)
    expect((await app.inject({ method: 'GET', url: '/explore', headers: viewer.headers })).statusCode).toBe(400)
    expect((await app.inject({ method: 'GET', url: '/explore', headers: viewer.headers, query: { cityId: randomUUID() } })).statusCode).toBe(404)
  })

  it('shows the City nearest the device for Near me', async () => {
    const viewer = await signUpUser()
    const far = await createCity(-60, -170)
    const near = await createCity(-59.9, -169.9)

    const carousels = await explore(viewer.headers, { latitude: '-59.95', longitude: '-169.95' })

    expect(carousels.city.id).toBe(near.id)
    expect(carousels.city.id).not.toBe(far.id)
  })

  it('fills a Collection from its rule: all its tags, its date range, a maximum price, in its City only', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const city = await createCity()
    const elsewhere = await createCity()
    const [collection] = await db.insert(collections).values({
      title: `NYE under $50 ${randomUUID()}`,
      cityId: city.id,
      tags: ['nye', 'party'],
      startsOn: new Date(Date.now() + 24 * 3600 * 1000).toISOString().slice(0, 10),
      endsOn: new Date(Date.now() + 5 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      maxPriceCents: 5000,
    }).returning()
    const free = await createPublicEvent(host.headers, city.name, { tags: ['nye', 'party', 'extra'], hoursFromNow: 48 })
    const cheap = await createPublicEvent(host.headers, city.name, { tags: ['nye', 'party'], hoursFromNow: 49 })
    await db.insert(ticketTiers).values({ eventId: cheap.id, position: 0, name: 'GA', priceCents: 5000, currency: 'USD', quantity: 10 })
    const pricey = await createPublicEvent(host.headers, city.name, { tags: ['nye', 'party'], hoursFromNow: 50 })
    await db.insert(ticketTiers).values([
      { eventId: pricey.id, position: 0, name: 'GA', priceCents: 5001, currency: 'USD', quantity: 10 },
      { eventId: pricey.id, position: 1, name: 'VIP', priceCents: 9000, currency: 'USD', quantity: 10 },
    ])
    await createPublicEvent(host.headers, city.name, { tags: ['nye'], hoursFromNow: 51 })
    await createPublicEvent(host.headers, city.name, { tags: ['nye', 'party'], hoursFromNow: 24 * 20 })
    await createPublicEvent(host.headers, elsewhere.name, { tags: ['nye', 'party'], hoursFromNow: 52 })

    const carousels = await explore(viewer.headers, { cityId: city.id })

    const shown = carousels.collections.find(({ id }) => id === collection!.id)
    expect(shown?.events.map(({ event }) => event.id)).toEqual([free.id, cheap.id])
  })

  it('reads a Collection\'s dates on the clocks of each Event\'s own timezone', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const city = await createCity()
    const day = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString().slice(0, 10)
    const nextDay = new Date(Date.parse(day) + 24 * 3600 * 1000).toISOString().slice(0, 10)
    const dayBefore = new Date(Date.parse(day) - 24 * 3600 * 1000).toISOString().slice(0, 10)
    const [collection] = await db.insert(collections).values({ title: `NYE ${randomUUID()}`, cityId: city.id, tags: [], startsOn: day, endsOn: day }).returning()
    const eveningInNewYork = await createPublicEvent(host.headers, city.name)
    await db.update(events).set({ startsAt: new Date(`${nextDay}T02:00:00Z`), timezone: 'America/New_York' }).where(eq(events.id, eveningInNewYork.id))
    const pastMidnightInBerlin = await createPublicEvent(host.headers, city.name)
    await db.update(events).set({ startsAt: new Date(`${dayBefore}T23:30:00Z`), timezone: 'Europe/Berlin' }).where(eq(events.id, pastMidnightInBerlin.id))
    const nextDayInUtc = await createPublicEvent(host.headers, city.name)
    await db.update(events).set({ startsAt: new Date(`${nextDay}T02:00:00Z`), timezone: 'UTC' }).where(eq(events.id, nextDayInUtc.id))

    const carousels = await explore(viewer.headers, { cityId: city.id })

    const shown = carousels.collections.find(({ id }) => id === collection!.id)
    expect(shown?.events.map(({ event }) => event.id)).toEqual([pastMidnightInBerlin.id, eveningInNewYork.id])
  })

  it('leaves out a Collection with no Events, and a rule left out does not apply', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const city = await createCity()
    const [empty] = await db.insert(collections).values({ title: `Empty ${randomUUID()}`, cityId: city.id, tags: ['nothing'] }).returning()
    const [open] = await db.insert(collections).values({ title: `Open ${randomUUID()}`, cityId: city.id, tags: [] }).returning()
    const event = await createPublicEvent(host.headers, city.name, { tags: ['anything'] })

    const carousels = await explore(viewer.headers, { cityId: city.id })

    expect(carousels.collections.map(({ id }) => id)).toEqual([open!.id])
    expect(carousels.collections[0]!.events.map(({ event: shown }) => shown.id)).toEqual([event.id])
    expect(carousels.collections.map(({ id }) => id)).not.toContain(empty!.id)
  })

  it('ranks Trending by the RSVPs and Interested stars of the last 7 days, most first', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const fans = await Promise.all([1, 2, 3, 4, 5].map(() => signUpUser()))
    const city = await createCity()
    const mixed = await createPublicEvent(host.headers, city.name, { title: 'Mixed' })
    const starred = await createPublicEvent(host.headers, city.name, { title: 'Starred' })
    const stale = await createPublicEvent(host.headers, city.name, { title: 'Stale' })
    const late = await createPublicEvent(host.headers, city.name, { title: 'Late' })
    await db.insert(guests).values([
      { eventId: mixed.id, userId: fans[0]!.user.id, status: 'Going' },
      { eventId: mixed.id, userId: fans[1]!.user.id, status: 'Maybe' },
      // Invited is no RSVP, and an RSVP older than 7 days does not count.
      { eventId: mixed.id, userId: fans[2]!.user.id, status: 'Invited' },
      ...fans.map(({ user }) => ({ eventId: stale.id, userId: user.id, status: 'Going' as const, createdAt: daysAgo(8), statusChangedAt: daysAgo(8) })),
      // Invited 8 days ago, but RSVPed today: these count.
      ...fans.slice(0, 2).map(({ user }) => ({ eventId: late.id, userId: user.id, status: 'Going' as const, createdAt: daysAgo(8) })),
    ])
    await db.insert(interests).values([
      { eventId: mixed.id, userId: fans[3]!.user.id },
      ...fans.slice(0, 3).map(({ user }) => ({ eventId: starred.id, userId: user.id })),
      { eventId: stale.id, userId: fans[0]!.user.id },
      { eventId: late.id, userId: fans[4]!.user.id, createdAt: daysAgo(9) },
    ])

    const carousels = await explore(viewer.headers, { cityId: city.id })

    // starred: 3 stars; mixed: 2 RSVPs + 1 star = 3; late: 2 RSVPs; stale: 1 star. The tie goes to the earlier Event.
    expect(carousels.trending.map(({ event }) => event.title)).toEqual(['Mixed', 'Starred', 'Late', 'Stale'])
    expect(carousels.trending.every(({ viewerIsInterested }) => !viewerIsInterested)).toBe(true)
  })

  it('shows only Published, Public, upcoming Events of Hosts with no Block either way, in Trending and Collections alike', async () => {
    const host = await signUpUser()
    const blockedHost = await signUpUser()
    const blockingHost = await signUpUser()
    const viewer = await signUpUser()
    const city = await createCity()
    await db.insert(collections).values({ title: `All ${randomUUID()}`, cityId: city.id, tags: [] })
    const shown = await createPublicEvent(host.headers, city.name, { title: 'Shown' })
    await createPublicEvent(host.headers, city.name, { title: 'Private', visibility: 'Private' })
    const past = await createPublicEvent(host.headers, city.name, { title: 'Past' })
    await db.update(events).set({ startsAt: daysAgo(3), endsAt: daysAgo(2) }).where(eq(events.id, past.id))
    // With no end time, an Event is Past 6 hours after it starts.
    const pastWithNoEnd = await createPublicEvent(host.headers, city.name, { title: 'Past with no end' })
    await db.update(events).set({ startsAt: new Date(Date.now() - 7 * 60 * 60 * 1000), endsAt: null }).where(eq(events.id, pastWithNoEnd.id))
    const cancelled = await createPublicEvent(host.headers, city.name, { title: 'Cancelled' })
    expect((await app.inject({ method: 'POST', url: `/events/${cancelled.id}/cancel`, headers: host.headers })).statusCode).toBe(200)
    await app.inject({ method: 'POST', url: '/events', headers: host.headers, payload: { title: 'Draft', timezone: 'UTC', startsAt: hoursFromNow(5) } })
    await createPublicEvent(blockedHost.headers, city.name, { title: 'By blocked' })
    expect((await app.inject({ method: 'PUT', url: `/users/${blockedHost.user.id}/block`, headers: viewer.headers })).statusCode).toBeLessThan(300)
    await createPublicEvent(blockingHost.headers, city.name, { title: 'By blocking' })
    expect((await app.inject({ method: 'PUT', url: `/users/${viewer.user.id}/block`, headers: blockingHost.headers })).statusCode).toBeLessThan(300)
    await db.insert(interests).values({ eventId: shown.id, userId: viewer.user.id })

    const carousels = await explore(viewer.headers, { cityId: city.id })

    expect(carousels.trending.map(({ event }) => event.title)).toEqual(['Shown'])
    expect(carousels.collections[0]!.events.map(({ event }) => event.title)).toEqual(['Shown'])
    expect(carousels.trending[0]!.viewerIsInterested).toBe(true)
  })
})
