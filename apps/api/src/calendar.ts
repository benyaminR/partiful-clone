import { and, eq, gte, inArray, lt, or } from 'drizzle-orm'
import type { CalendarEntry, CalendarFilter, City, SearchEventResult, SessionUser } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { isCohostOf, selectHomeEvents } from './event-routes.ts'
import { isPublicFor } from './search.ts'
import { events, guests, interests } from './schema.ts'

/**
 * The Events starting in a range that the viewer hosts (as Host or Cohost, Drafts included), is Going to or Invited to (Published
 * only) or starred Interested (Published Public only), each with the filters it matches, soonest first. Past Events are included.
 */
export async function readCalendar(db: Database, viewer: SessionUser, from: Date, to: Date): Promise<CalendarEntry[]> {
  const going = db.select({ eventId: guests.eventId }).from(guests).where(and(eq(guests.userId, viewer.id), eq(guests.status, 'Going')))
  const invited = db.select({ eventId: guests.eventId }).from(guests).where(and(eq(guests.userId, viewer.id), eq(guests.status, 'Invited')))
  const starred = db.select({ eventId: interests.eventId }).from(interests).where(eq(interests.userId, viewer.id))
  const related = await selectHomeEvents(db, viewer, and(
    gte(events.startsAt, from),
    lt(events.startsAt, to),
    or(
      eq(events.hostId, viewer.id),
      isCohostOf(db, viewer),
      and(eq(events.status, 'Published'), or(inArray(events.id, going), inArray(events.id, invited))),
      and(eq(events.status, 'Published'), eq(events.visibility, 'Public'), inArray(events.id, starred)),
    ),
  ))
  const ids = (rows: { eventId: string }[]) => new Set(rows.map(({ eventId }) => eventId))
  const [goingIds, invitedIds, starredIds] = await Promise.all([going, invited, starred].map(async (query) => ids(await query)))
  return related.map((event) => {
    const isPublished = event.status === 'Published'
    const filters: CalendarFilter[] = []
    if (isPublished && goingIds!.has(event.id)) filters.push('Going')
    if (event.viewerRole !== null) filters.push('Hosting')
    if (isPublished && event.visibility === 'Public' && starredIds!.has(event.id)) filters.push('Interested')
    if (isPublished && invitedIds!.has(event.id)) filters.push('Invites')
    return { event, filters }
  }).filter(({ filters }) => filters.length > 0)
}

const DAY_MS = 24 * 60 * 60 * 1000

/** The City's Published Public Events on a `YYYY-MM-DD` day, past or not, the day read in each Event's own timezone, soonest first. */
export async function readEventsOnDay(db: Database, viewer: SessionUser, city: City, date: string): Promise<SearchEventResult[]> {
  // Timezones differ by at most a day from UTC either way, so fetch that window and keep the Events whose own date matches.
  const dayStart = new Date(`${date}T00:00:00Z`).getTime()
  const window = await selectHomeEvents(db, viewer, and(
    isPublicFor(db, viewer),
    eq(events.locationCity, city.name),
    gte(events.startsAt, new Date(dayStart - DAY_MS)),
    lt(events.startsAt, new Date(dayStart + 2 * DAY_MS)),
  ))
  const onDay = window.filter((event) => localDateOf(new Date(event.startsAt), event.timezone) === date)
  const starred = new Set((await db.select({ eventId: interests.eventId }).from(interests).where(eq(interests.userId, viewer.id))).map(({ eventId }) => eventId))
  return onDay.map((event) => ({ event, viewerIsInterested: starred.has(event.id) }))
}

/** The `YYYY-MM-DD` date of an instant on the clocks of a timezone. */
const localDateOf = (instant: Date, timezone: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(instant)
