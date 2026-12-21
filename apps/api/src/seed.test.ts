import { and, count, eq, gte, inArray, like, notLike } from 'drizzle-orm'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { chipIns, cities, collections, events, guests, interests, ticketTiers, users } from './schema.ts'
import { seedDatabase } from './seed.ts'

const { sql, db } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

describe('seedDatabase', () => {
  it('creates test Users who log in with the documented credentials', async () => {
    await seedDatabase(db)

    for (const email of ['ada@partiful-clone.test', 'grace@partiful-clone.test']) {
      const answer = await app.inject({ method: 'POST', url: '/auth/log-in', payload: { email, password: 'partiful-test' } })
      expect(answer.statusCode).toBe(200)
    }
  })

  it('can run again over an already seeded database', async () => {
    await seedDatabase(db)

    await expect(seedDatabase(db)).resolves.toBeUndefined()
  })
})

describe('seedDatabase profiles', () => {
  it('gives test Users a set-up profile, some with a phone number for contact matching', async () => {
    await seedDatabase(db)

    const logIn = await app.inject({ method: 'POST', url: '/auth/log-in', payload: { email: 'ada@partiful-clone.test', password: 'partiful-test' } })
    const profile = await app.inject({ method: 'GET', url: '/me/profile', headers: { authorization: `Bearer ${logIn.json().accessToken}` } })

    expect(profile.json()).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace', phone: '+12125550101' })
  })
})

/** Test files share one database, so these counts look only at Events hosted by seeded Users and the seeded Cities (other tests' are named "City …"). */
const seededEventIds = () => db.select({ id: events.id }).from(events)
  .innerJoin(users, eq(events.hostId, users.id)).where(like(users.email, '%@partiful-clone.test'))

describe('seedDatabase discovery data', () => {
  it('creates the cities New York and Hamm with coordinates', async () => {
    await seedDatabase(db)

    const rows = await db.select().from(cities).where(notLike(cities.name, 'City %'))

    expect(rows.map((city) => city.name).sort()).toEqual(['Hamm', 'New York'])
    for (const city of rows) {
      expect(city.latitude).toBeTypeOf('number')
      expect(city.longitude).toBeTypeOf('number')
    }
  })

  it('creates about 40 Public Events in both cities with coordinates and tags', async () => {
    await seedDatabase(db)

    const publicEvents = (await db.select({ event: events }).from(events)
      .innerJoin(users, eq(events.hostId, users.id))
      .where(and(like(users.email, '%@partiful-clone.test'), eq(events.visibility, 'Public'), eq(events.status, 'Published')))).map((row) => row.event)

    expect(publicEvents.length).toBeGreaterThanOrEqual(36)
    expect(publicEvents.length).toBeLessThanOrEqual(44)
    expect(new Set(publicEvents.map((event) => event.locationCity))).toEqual(new Set(['New York', 'Hamm']))
    for (const event of publicEvents) {
      expect(event.locationLatitude).not.toBeNull()
      expect(event.locationLongitude).not.toBeNull()
      expect(event.tags.length).toBeGreaterThan(0)
    }
  })

  it('starts each Event at a local evening time in its City\'s timezone', async () => {
    await seedDatabase(db)

    const rows = await db.select({ title: events.title, startsAt: events.startsAt, timezone: events.timezone }).from(events)
      .where(and(inArray(events.id, seededEventIds()), inArray(events.title, ['Rooftop NYE Countdown', 'Silvester im Zentrum', 'Sunday Run Club'])))
    const localTime = (row: (typeof rows)[number]) => new Intl.DateTimeFormat('en-US', { timeZone: row.timezone, month: 'numeric', day: 'numeric', hour: 'numeric', hourCycle: 'h23' }).format(row.startsAt)

    expect(rows.find((row) => row.title === 'Rooftop NYE Countdown')).toMatchObject({ timezone: 'America/New_York' })
    expect(localTime(rows.find((row) => row.title === 'Rooftop NYE Countdown')!)).toBe('12/31, 21')
    expect(localTime(rows.find((row) => row.title === 'Silvester im Zentrum')!)).toBe('12/31, 21')
    expect(localTime(rows.find((row) => row.title === 'Sunday Run Club')!)).toMatch(/, 19$/)
  })

  it('makes some Public Events ticketed and some Chip In, and a few Private', async () => {
    await seedDatabase(db)

    const [ticketed] = await db.select({ n: count() }).from(ticketTiers).where(inArray(ticketTiers.eventId, seededEventIds()))
    const [chipInEvents] = await db.select({ n: count() }).from(chipIns).where(inArray(chipIns.eventId, seededEventIds()))
    const [privateEvents] = await db.select({ n: count() }).from(events).where(and(inArray(events.id, seededEventIds()), eq(events.visibility, 'Private')))

    expect(ticketed?.n).toBeGreaterThan(0)
    expect(chipInEvents?.n).toBeGreaterThan(0)
    expect(privateEvents?.n).toBeGreaterThan(0)
  })

  it('defines Collections as rules in one city on tags, a date range and a maximum price', async () => {
    await seedDatabase(db)

    const rows = await db.select({ title: collections.title, city: cities.name, tags: collections.tags, startsOn: collections.startsOn, endsOn: collections.endsOn, maxPriceCents: collections.maxPriceCents })
      .from(collections).innerJoin(cities, eq(collections.cityId, cities.id)).where(notLike(cities.name, 'City %'))

    const titles = rows.map((row) => row.title)
    expect(titles).toEqual(expect.arrayContaining(['NYE with an open bar', 'NYE under $50', "It's the holiday season", 'See a show']))
    expect(new Set(rows.map((row) => row.city))).toEqual(new Set(['New York', 'Hamm']))
    const underFifty = rows.find((row) => row.title === 'NYE under $50')
    expect(underFifty?.maxPriceCents).toBe(5000)
    expect(underFifty?.startsOn).not.toBeNull()
    expect(underFifty?.endsOn).not.toBeNull()
    expect(rows.find((row) => row.title === 'See a show')?.tags).toContain('show')
  })

  it('spreads RSVP and Interested activity over each of the last 7 days', async () => {
    await seedDatabase(db)

    const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const rsvps = await db.select({ at: guests.createdAt }).from(guests)
      .where(and(inArray(guests.eventId, seededEventIds()), gte(guests.createdAt, since), inArray(guests.status, ['Going', 'Maybe'])))
    const stars = await db.select({ at: interests.createdAt }).from(interests).where(and(inArray(interests.eventId, seededEventIds()), gte(interests.createdAt, since)))

    const days = new Set([...rsvps, ...stars].map((row) => Math.floor((Date.now() - row.at.getTime()) / (24 * 60 * 60 * 1000))))
    expect([...days].sort()).toEqual([0, 1, 2, 3, 4, 5, 6])
    expect(rsvps.length).toBeGreaterThan(0)
    expect(stars.length).toBeGreaterThan(0)
  })

  it('leaves every row count unchanged when run again', async () => {
    await seedDatabase(db)
    const countRows = async () => [
      (await db.select({ n: count() }).from(events).where(inArray(events.id, seededEventIds())))[0]?.n,
      (await db.select({ n: count() }).from(guests).where(inArray(guests.eventId, seededEventIds())))[0]?.n,
      (await db.select({ n: count() }).from(interests).where(inArray(interests.eventId, seededEventIds())))[0]?.n,
      (await db.select({ n: count() }).from(cities).where(notLike(cities.name, 'City %')))[0]?.n,
      (await db.select({ n: count() }).from(collections).innerJoin(cities, eq(collections.cityId, cities.id)).where(notLike(cities.name, 'City %')))[0]?.n,
      (await db.select({ n: count() }).from(ticketTiers).where(inArray(ticketTiers.eventId, seededEventIds())))[0]?.n,
      (await db.select({ n: count() }).from(chipIns).where(inArray(chipIns.eventId, seededEventIds())))[0]?.n,
    ]
    const before = await countRows()

    await seedDatabase(db)

    expect(await countRows()).toEqual(before)
  })
})
