import { and, asc, eq, gte, inArray, sql } from 'drizzle-orm'
import type { City, ExploreCollection, ExploreCarousels, SearchEventResult, SessionUser } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { selectHomeEvents } from './event-routes.ts'
import { isPublicUpcomingFor } from './search.ts'
import { cities, collections, events, guests, interests, ticketTiers } from './schema.ts'

const TRENDING_DAYS = 7
const DAY_MS = 24 * 60 * 60 * 1000

/** The seeded Cities, by name. */
export const readCities = (db: Database): Promise<City[]> => db.select().from(cities).orderBy(asc(cities.name))

/** The City whose centre lies nearest the point, or `undefined` while there are no Cities. */
export async function readNearestCity(db: Database, latitude: number, longitude: number): Promise<City | undefined> {
  const squaredDistance = (city: City) => (city.latitude - latitude) ** 2 + ((city.longitude - longitude) * Math.cos(latitude * Math.PI / 180)) ** 2
  return (await readCities(db)).sort((a, b) => squaredDistance(a) - squaredDistance(b))[0]
}

/** The City, or `undefined` if there is none with this id. */
export async function readCity(db: Database, cityId: string): Promise<City | undefined> {
  return (await db.select().from(cities).where(eq(cities.id, cityId)))[0]
}

/**
 * The carousels Explore shows for a City: each Collection that has Events, and Trending. Both draw on the City's upcoming Published
 * Public Events, never those of a User who Blocks the viewer or whom the viewer Blocks.
 */
export async function readExploreCarousels(db: Database, viewer: SessionUser, city: City): Promise<ExploreCarousels> {
  const inCity = and(isPublicUpcomingFor(db, viewer), eq(events.locationCity, city.name))
  const since = new Date(Date.now() - TRENDING_DAYS * DAY_MS)
  const recentRsvps = db.$count(guests, and(eq(guests.eventId, events.id), inArray(guests.status, ['Going', 'Maybe']), gte(guests.statusChangedAt, since)))
  const recentStars = db.$count(interests, and(eq(interests.eventId, events.id), gte(interests.createdAt, since)))
  const candidates = await db.select({
    id: events.id,
    tags: events.tags,
    startsAt: events.startsAt,
    timezone: events.timezone,
    priceCents: sql<number>`coalesce((select min(${ticketTiers.priceCents}) from ${ticketTiers} where ${ticketTiers.eventId} = ${sql.raw('"events"."id"')}), 0)`,
    trendingScore: sql<number>`${recentRsvps} + ${recentStars}`,
  }).from(events).where(inCity)

  const cityCollections = await db.select().from(collections).where(eq(collections.cityId, city.id)).orderBy(asc(collections.title))
  const picked = cityCollections.map((collection) => ({
    collection,
    ids: candidates.filter((event) => matchesRule(collection, event)).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).map(({ id }) => id),
  })).filter(({ ids }) => ids.length > 0)
  const trendingIds = [...candidates]
    .sort((a, b) => b.trendingScore - a.trendingScore || a.startsAt.getTime() - b.startsAt.getTime())
    .map(({ id }) => id)

  const needed = new Set([...trendingIds, ...picked.flatMap(({ ids }) => ids)])
  const results = new Map((await toSearchEventResults(db, viewer, [...needed])).map((result) => [result.event.id, result]))
  const resultsOf = (ids: string[]) => ids.map((id) => results.get(id)!)
  return {
    city,
    collections: picked.map(({ collection, ids }): ExploreCollection => ({ id: collection.id, title: collection.title, events: resultsOf(ids) })),
    trending: resultsOf(trendingIds),
  }
}

/**
 * Whether an Event carries all of a Collection's tags, starts within its dates (the end date included, both read in the Event's
 * own timezone) and costs at most its price.
 */
function matchesRule(collection: typeof collections.$inferSelect, event: { tags: string[], startsAt: Date, timezone: string, priceCents: number }): boolean {
  if (!collection.tags.every((tag) => event.tags.includes(tag))) return false
  const startsOn = localDateOf(event.startsAt, event.timezone)
  if (collection.startsOn !== null && startsOn < collection.startsOn) return false
  if (collection.endsOn !== null && startsOn > collection.endsOn) return false
  return collection.maxPriceCents === null || event.priceCents <= collection.maxPriceCents
}

/** The `YYYY-MM-DD` date of an instant on the clocks of a timezone. */
const localDateOf = (instant: Date, timezone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)

async function toSearchEventResults(db: Database, viewer: SessionUser, eventIds: string[]): Promise<SearchEventResult[]> {
  if (eventIds.length === 0) return []
  const shown = await selectHomeEvents(db, viewer, inArray(events.id, eventIds))
  const starred = new Set((await db.select({ eventId: interests.eventId }).from(interests).where(eq(interests.userId, viewer.id))).map(({ eventId }) => eventId))
  return shown.map((event) => ({ event, viewerIsInterested: starred.has(event.id) }))
}
