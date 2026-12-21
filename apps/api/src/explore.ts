import { and, asc, eq, gte, inArray, notExists, or, sql } from 'drizzle-orm'
import type { City, ExploreCollection, ExploreCarousels, SearchEventResult, SessionUser } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { isNotPast, selectHomeEvents } from './event-routes.ts'
import { blocks, cities, collections, events, guests, interests, ticketTiers } from './schema.ts'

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
  const inCity = and(
    eq(events.status, 'Published'),
    eq(events.visibility, 'Public'),
    isNotPast,
    eq(events.locationCity, city.name),
    notExists(db.select({ blockerId: blocks.blockerId }).from(blocks).where(or(
      and(eq(blocks.blockerId, viewer.id), eq(blocks.blockedId, events.hostId)),
      and(eq(blocks.blockerId, events.hostId), eq(blocks.blockedId, viewer.id)),
    ))),
  )
  const since = new Date(Date.now() - TRENDING_DAYS * DAY_MS)
  const recentRsvps = db.$count(guests, and(eq(guests.eventId, events.id), inArray(guests.status, ['Going', 'Maybe']), gte(guests.statusChangedAt, since)))
  const recentStars = db.$count(interests, and(eq(interests.eventId, events.id), gte(interests.createdAt, since)))
  const candidates = await db.select({
    id: events.id,
    tags: events.tags,
    startsAt: events.startsAt,
    priceCents: sql<number>`coalesce((select min(${ticketTiers.priceCents}) from ${ticketTiers} where ${ticketTiers.eventId} = ${sql.raw('"events"."id"')}), 0)`,
    trendingScore: sql<number>`${recentRsvps} + ${recentStars}`,
  }).from(events).where(inCity)

  const ruleSet = await db.select().from(collections).where(eq(collections.cityId, city.id)).orderBy(asc(collections.title))
  const picked = ruleSet.map((rule) => ({
    rule,
    ids: candidates.filter((event) => matchesRule(rule, event)).sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime()).map(({ id }) => id),
  })).filter(({ ids }) => ids.length > 0)
  const trendingIds = [...candidates]
    .sort((a, b) => b.trendingScore - a.trendingScore || a.startsAt.getTime() - b.startsAt.getTime())
    .map(({ id }) => id)

  const needed = new Set([...trendingIds, ...picked.flatMap(({ ids }) => ids)])
  const results = new Map((await toSearchEventResults(db, viewer, [...needed])).map((result) => [result.event.id, result]))
  const resultsOf = (ids: string[]) => ids.map((id) => results.get(id)!)
  return {
    city,
    collections: picked.map(({ rule, ids }): ExploreCollection => ({ id: rule.id, title: rule.title, events: resultsOf(ids) })),
    trending: resultsOf(trendingIds),
  }
}

/** Whether an Event carries all of a Collection's tags, starts within its dates (the end date included) and costs at most its price. */
function matchesRule(rule: typeof collections.$inferSelect, event: { tags: string[], startsAt: Date, priceCents: number }): boolean {
  if (!rule.tags.every((tag) => event.tags.includes(tag))) return false
  if (rule.startsOn !== null && event.startsAt.getTime() < Date.parse(rule.startsOn)) return false
  if (rule.endsOn !== null && event.startsAt.getTime() >= Date.parse(rule.endsOn) + DAY_MS) return false
  return rule.maxPriceCents === null || event.priceCents <= rule.maxPriceCents
}

async function toSearchEventResults(db: Database, viewer: SessionUser, eventIds: string[]): Promise<SearchEventResult[]> {
  if (eventIds.length === 0) return []
  const shown = await selectHomeEvents(db, viewer, inArray(events.id, eventIds))
  const starred = new Set((await db.select({ eventId: interests.eventId }).from(interests).where(eq(interests.userId, viewer.id))).map(({ eventId }) => eventId))
  return shown.map((event) => ({ event, viewerIsInterested: starred.has(event.id) }))
}
