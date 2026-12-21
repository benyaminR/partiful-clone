import { and, inArray } from 'drizzle-orm'
import type { ChipInCurrency } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { chipIns, cities, collections, events, guests, interests, ticketTiers, users } from './schema.ts'

const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

const CITIES = [
  { name: 'New York', latitude: 40.7128, longitude: -74.006, timezone: 'America/New_York', currency: 'USD' },
  { name: 'Hamm', latitude: 51.6806, longitude: 7.8142, timezone: 'Europe/Berlin', currency: 'EUR' },
] as const

type CityName = (typeof CITIES)[number]['name']

/** `when` is a number of days from today, or `nye` for the evening of the coming 31 December. */
interface SeedEvent {
  title: string
  city: CityName
  when: number | 'nye'
  tags: string[]
  /** Spread around the city centre, in hundredths of a degree. */
  offset: [number, number]
  /** A ticketed Event's one Ticket Tier price, in cents. */
  ticketCents?: number
  /** A Chip In's amount per Guest, in whole units. */
  chipIn?: string
  visibility?: 'Public' | 'Private'
}

const SEED_EVENTS: SeedEvent[] = [
  { title: 'Rooftop NYE Countdown', city: 'New York', when: 'nye', tags: ['nye', 'open-bar', 'party'], offset: [1, 2], ticketCents: 12000 },
  { title: 'Brooklyn Warehouse NYE', city: 'New York', when: 'nye', tags: ['nye', 'music', 'party'], offset: [-3, 4], ticketCents: 4500 },
  { title: 'Midnight Jazz in the Village', city: 'New York', when: 'nye', tags: ['nye', 'music', 'show'], offset: [-1, -1], ticketCents: 3500 },
  { title: 'Open Bar NYE at the Loft', city: 'New York', when: 'nye', tags: ['nye', 'open-bar'], offset: [2, -2], ticketCents: 9500 },
  { title: 'Potluck NYE in Astoria', city: 'New York', when: 'nye', tags: ['nye', 'food'], offset: [5, 6], chipIn: '15' },
  { title: 'Times Square Watch Party', city: 'New York', when: 'nye', tags: ['nye', 'party'], offset: [3, 1] },
  { title: 'Holiday Cookie Swap', city: 'New York', when: 2, tags: ['holiday', 'food'], offset: [-2, 3], chipIn: '10' },
  { title: 'Winter Village Skate Night', city: 'New York', when: 3, tags: ['holiday', 'outdoors'], offset: [0, 1], ticketCents: 2500 },
  { title: 'Ugly Sweater Karaoke', city: 'New York', when: 4, tags: ['holiday', 'music', 'party'], offset: [-4, -3] },
  { title: 'Broadway Matinee Meetup', city: 'New York', when: 5, tags: ['show', 'art'], offset: [0, 0], ticketCents: 8900 },
  { title: 'Stand-Up at the Cellar', city: 'New York', when: 6, tags: ['show', 'comedy'], offset: [-1, 2], ticketCents: 3000 },
  { title: 'Off-Broadway Opening Night', city: 'New York', when: 8, tags: ['show', 'art'], offset: [1, -1], ticketCents: 6500 },
  { title: 'Gallery Opening in Chelsea', city: 'New York', when: 9, tags: ['art'], offset: [-2, 0] },
  { title: 'Sunday Run Club', city: 'New York', when: 10, tags: ['sports', 'outdoors', 'wellness'], offset: [4, 5] },
  { title: 'Tech Founders Happy Hour', city: 'New York', when: 11, tags: ['tech', 'party'], offset: [2, 3], chipIn: '20' },
  { title: 'Rooftop Film Night', city: 'New York', when: 13, tags: ['film', 'outdoors'], offset: [-5, -2], ticketCents: 1800 },
  { title: 'Dumpling Crawl', city: 'New York', when: 14, tags: ['food'], offset: [1, 1], chipIn: '25' },
  { title: 'Vintage Market Sunday', city: 'New York', when: 17, tags: ['market', 'art'], offset: [3, -4] },
  { title: 'Yoga in the Park', city: 'New York', when: 19, tags: ['wellness', 'outdoors'], offset: [-3, 5] },
  { title: 'Indie Showcase at Bowery', city: 'New York', when: 22, tags: ['show', 'music'], offset: [0, -3], ticketCents: 2800 },
  { title: 'Silvester im Zentrum', city: 'Hamm', when: 'nye', tags: ['nye', 'party', 'open-bar'], offset: [1, 1], ticketCents: 7500 },
  { title: 'Silvesterparty im Kurpark', city: 'Hamm', when: 'nye', tags: ['nye', 'party', 'outdoors'], offset: [-2, 2], ticketCents: 2500 },
  { title: 'Feuerwerk am Datteln-Hamm-Kanal', city: 'Hamm', when: 'nye', tags: ['nye', 'outdoors'], offset: [3, -1] },
  { title: 'Silvester-Raclette bei Freunden', city: 'Hamm', when: 'nye', tags: ['nye', 'food'], offset: [0, 3], chipIn: '12' },
  { title: 'Weihnachtsmarkt Glühwein Treff', city: 'Hamm', when: 1, tags: ['holiday', 'market', 'food'], offset: [0, 0] },
  { title: 'Plätzchen backen', city: 'Hamm', when: 2, tags: ['holiday', 'food'], offset: [-1, 2], chipIn: '8' },
  { title: 'Adventskonzert im Maximilianpark', city: 'Hamm', when: 3, tags: ['holiday', 'music', 'show'], offset: [4, 3], ticketCents: 1800 },
  { title: 'Krippenspiel und Punsch', city: 'Hamm', when: 4, tags: ['holiday', 'show'], offset: [-2, -2] },
  { title: 'Winterlicher Handwerkermarkt', city: 'Hamm', when: 6, tags: ['market', 'holiday', 'art'], offset: [2, -3] },
  { title: 'Kabarett im Kulturbahnhof', city: 'Hamm', when: 7, tags: ['show', 'comedy'], offset: [1, 2], ticketCents: 2200 },
  { title: 'Theaterabend im Gustav-Lübcke', city: 'Hamm', when: 9, tags: ['show', 'art'], offset: [-1, 1], ticketCents: 3400 },
  { title: 'Lesung in der Stadtbibliothek', city: 'Hamm', when: 10, tags: ['art'], offset: [0, -1] },
  { title: 'Lippe-Lauf Treff', city: 'Hamm', when: 12, tags: ['sports', 'outdoors'], offset: [5, 2] },
  { title: 'Techno im Bunker', city: 'Hamm', when: 13, tags: ['music', 'party'], offset: [-3, 0], ticketCents: 1500 },
  { title: 'Kinoabend im Schloss', city: 'Hamm', when: 15, tags: ['film'], offset: [2, 1], ticketCents: 900 },
  { title: 'Gemeinsam Kochen', city: 'Hamm', when: 16, tags: ['food'], offset: [-4, 2], chipIn: '18' },
  { title: 'Entwickler-Stammtisch', city: 'Hamm', when: 18, tags: ['tech'], offset: [1, -2], chipIn: '5' },
  { title: 'Yoga am Kanal', city: 'Hamm', when: 20, tags: ['wellness', 'outdoors'], offset: [3, 3] },
  { title: 'Flohmarkt am Sonntag', city: 'Hamm', when: 23, tags: ['market'], offset: [-2, -1] },
  { title: 'Akustik-Abend im Café', city: 'Hamm', when: 25, tags: ['music', 'show'], offset: [0, 4], ticketCents: 1200 },
  { title: 'Housewarming in Brooklyn', city: 'New York', when: 12, tags: ['party'], offset: [2, 2], visibility: 'Private' },
  { title: 'Surprise Birthday Dinner', city: 'New York', when: 7, tags: ['food'], offset: [-1, -2], visibility: 'Private' },
  { title: 'Spieleabend zu Hause', city: 'Hamm', when: 5, tags: ['party'], offset: [1, 0], visibility: 'Private' },
]

/** The Collections' seed rules. `nye` is the span around the coming 31 December. */
const SEED_COLLECTIONS = [
  { title: 'NYE with an open bar', city: 'New York', tags: ['nye', 'open-bar'], range: 'nye' },
  { title: 'NYE under $50', city: 'New York', tags: ['nye'], range: 'nye', maxPriceCents: 5000 },
  { title: "It's the holiday season", city: 'New York', tags: ['holiday'], range: 'holidays' },
  { title: 'See a show', city: 'New York', tags: ['show'], range: null },
  { title: 'Silvester in Hamm', city: 'Hamm', tags: ['nye'], range: 'nye' },
  { title: 'Silvester under 30 €', city: 'Hamm', tags: ['nye'], range: 'nye', maxPriceCents: 3000 },
  { title: 'Weihnachtsmärkte in Hamm', city: 'Hamm', tags: ['holiday', 'market'], range: 'holidays' },
  { title: 'Shows in Hamm', city: 'Hamm', tags: ['show'], range: null },
] as const

const isoDate = (date: Date) => date.toISOString().slice(0, 10)

/** The wall-clock date and time in `timezone` at `instant`, read as if it were UTC. */
function wallClockAsUtc(instant: number, timezone: string): number {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(instant).map((part) => [part.type, Number(part.value)]))
  return Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!, parts.second!)
}

/** The instant `hour`:00 falls in `timezone` on the local date whose midnight, read as if it were UTC, is `localDate`. */
function atLocalTime(localDate: number, hour: number, timezone: string): Date {
  const asUtc = localDate + hour * HOUR_MS
  return new Date(asUtc - (wallClockAsUtc(asUtc, timezone) - asUtc))
}

/** When a seeded Event starts: 21:00 local on the coming 31 December for `nye`, else 19:00 local `when` days from today. */
function seedStartsAt(seed: SeedEvent, city: (typeof CITIES)[number], now: number): Date {
  if (seed.when === 'nye') return atLocalTime(Date.UTC(new Date(now).getUTCFullYear(), 11, 31), 21, city.timezone)
  const today = new Date(wallClockAsUtc(now, city.timezone))
  return atLocalTime(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + seed.when), 19, city.timezone)
}

/** Inserts one seeded Event with its Ticket Tier or Chip In, if it has one. */
async function insertSeedEvent(db: Database, seed: SeedEvent, hostId: string, now: number): Promise<void> {
  const city = CITIES.find((candidate) => candidate.name === seed.city)!
  const startsAt = seedStartsAt(seed, city, now)
  const [event] = await db.insert(events).values({
    hostId,
    status: 'Published',
    title: seed.title,
    startsAt,
    endsAt: new Date(startsAt.getTime() + 4 * HOUR_MS),
    timezone: city.timezone,
    locationText: `${seed.title} venue, ${city.name}`,
    locationLatitude: city.latitude + seed.offset[0] / 100,
    locationLongitude: city.longitude + seed.offset[1] / 100,
    locationCity: city.name,
    description: `${seed.title}: a seeded ${seed.visibility ?? 'Public'} Event in ${city.name}.`,
    visibility: seed.visibility ?? 'Public',
    tags: seed.tags,
  }).returning({ id: events.id })
  if (seed.ticketCents !== undefined) {
    await db.insert(ticketTiers).values({ eventId: event!.id, position: 0, name: 'General admission', priceCents: seed.ticketCents, currency: city.currency, quantity: 100 })
  }
  if (seed.chipIn !== undefined) {
    await db.insert(chipIns).values({ eventId: event!.id, requirement: 'Optional', amount: seed.chipIn, currency: city.currency satisfies ChipInCurrency, handles: [{ app: 'Venmo', handle: 'partiful-clone-demo' }] })
  }
}

/** Adds the Cities, Public Events, Collections and the last week's RSVP and Interested activity. Safe to run again. */
export async function seedDiscovery(db: Database, seededUserEmails: string[]): Promise<void> {
  const now = Date.now()
  const nyeYear = new Date(now).getUTCFullYear()
  const holidayRange = { startsOn: isoDate(new Date(now)), endsOn: `${nyeYear}-12-31` }
  const nyeRange = { startsOn: `${nyeYear}-12-30`, endsOn: `${nyeYear + 1}-01-01` }

  await db.insert(cities)
    .values(CITIES.map(({ name, latitude, longitude }) => ({ name, latitude, longitude })))
    .onConflictDoNothing({ target: cities.name })
  const cityRows = await db.select().from(cities)

  const seededUsers = await db.select({ id: users.id }).from(users)
    .where(inArray(users.email, seededUserEmails)).orderBy(users.email)
  const seededUserIds = seededUsers.map((user) => user.id)

  const existingTitles = new Set((await db.select({ title: events.title }).from(events)
    .where(inArray(events.hostId, seededUserIds))).map((event) => event.title))

  for (const [index, seed] of SEED_EVENTS.entries()) {
    if (existingTitles.has(seed.title)) continue
    await insertSeedEvent(db, seed, seededUsers[index % seededUsers.length]!.id, now)
  }

  const cityIdByName = new Map(cityRows.map((city) => [city.name, city.id]))
  await db.insert(collections).values(SEED_COLLECTIONS.map((rule) => ({
    title: rule.title,
    cityId: cityIdByName.get(rule.city)!,
    tags: [...rule.tags],
    ...(rule.range === 'nye' ? nyeRange : rule.range === 'holidays' ? holidayRange : {}),
    maxPriceCents: 'maxPriceCents' in rule ? rule.maxPriceCents : null,
  }))).onConflictDoNothing({ target: collections.title })

  const seededEvents = await db.select({ id: events.id, title: events.title, hostId: events.hostId, visibility: events.visibility }).from(events)
    .where(and(inArray(events.hostId, seededUserIds), inArray(events.title, SEED_EVENTS.map((seed) => seed.title))))
  const publicEvents = seededEvents.filter((event) => event.visibility === 'Public')
  const activityAt = (day: number, hour: number) => new Date(now - day * DAY_MS - hour * HOUR_MS)
  const rsvpRows: (typeof guests.$inferInsert)[] = []
  const interestRows: (typeof interests.$inferInsert)[] = []
  for (const [index, event] of publicEvents.entries()) {
    for (let k = 0; k < (index % 4) + 2; k++) {
      const user = seededUsers[(index * 3 + k + 1) % seededUsers.length]!
      if (user.id === event.hostId) continue
      const at = activityAt((index + k) % 7, 1 + ((index * 5 + k * 7) % 20))
      rsvpRows.push({ eventId: event.id, userId: user.id, status: k % 3 === 2 ? 'Maybe' : 'Going', createdAt: at, statusChangedAt: at })
    }
    for (let k = 0; k < index % 3 + 1; k++) {
      const user = seededUsers[(index * 7 + k + 2) % seededUsers.length]!
      if (user.id === event.hostId) continue
      interestRows.push({ eventId: event.id, userId: user.id, createdAt: activityAt((index + 2 * k + 1) % 7, 1 + ((index * 3 + k * 5) % 20)) })
    }
  }
  await db.insert(guests).values(rsvpRows).onConflictDoNothing()
  await db.insert(interests).values(interestRows).onConflictDoNothing()
}
