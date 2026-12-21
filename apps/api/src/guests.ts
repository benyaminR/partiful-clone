import { and, asc, count, eq, inArray, ne, sql } from 'drizzle-orm'
import { GUEST_STATUSES, type Event, type GuestList, type GuestListDisplay, type GuestListPreview, type GuestStatus, type RsvpRequest } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { notify, type Transaction } from './notifications.ts'
import { events, guests, users } from './schema.ts'

/** The most avatars the Guest List Preview stacks. */
const AVATAR_STACK_SIZE = 5

/**
 * What became of an RSVP: recorded, turned away because the Guest and their Plus Ones do not fit the Event's
 * Capacity, or turned away because they bring more Plus Ones than the Event's Plus One limit.
 */
export type RsvpOutcome = { kind: 'Recorded' } | { kind: 'Event is full' } | { kind: 'Too many Plus Ones', plusOneLimit: number }

/**
 * Records the User's RSVP: makes them a Guest of the Event, or changes their Guest Status and Plus Ones.
 * A Going Guest who does not fit the Capacity with their Plus Ones is Waitlisted if the Waitlist is on, and otherwise
 * turned away; a Guest already Going keeps their spot rather than lose it to the Waitlist. Any spot the
 * RSVP frees goes to the Waitlist.
 */
export async function rsvp(db: Database, { eventId, userId, guestStatus, plusOnes }: { eventId: string, userId: string } & Required<RsvpRequest>): Promise<RsvpOutcome> {
  return db.transaction(async (tx) => {
    const event = await lockEvent(tx, eventId)
    if (plusOnes > event.plusOneLimit) return { kind: 'Too many Plus Ones', plusOneLimit: event.plusOneLimit }
    const keptPlusOnes = guestStatus === 'Can\'t Go' ? 0 : plusOnes
    let status: GuestStatus = guestStatus
    if (guestStatus === 'Going' && !fits(spotsTakenBy(keptPlusOnes), await countSpotsLeft(tx, event, userId))) {
      if (!event.waitlistEnabled || (await readGuest(tx, eventId, userId))?.status === 'Going') return { kind: 'Event is full' }
      status = 'Waitlisted'
    }

    await tx.insert(guests).values({ eventId, userId, status, plusOnes: keptPlusOnes })
      .onConflictDoUpdate({
        target: [guests.eventId, guests.userId],
        // A Waitlisted Guest who RSVPs Going again keeps their place on the Waitlist.
        set: { status, plusOnes: keptPlusOnes, statusChangedAt: sql`case when ${guests.status} = excluded.status then ${guests.statusChangedAt} else now() end` },
      })
    await promoteWaitlist(tx, event)
    return { kind: 'Recorded' }
  })
}

/**
 * Locks the Event's row until the transaction ends, so the changes to its Going spots are made one at
 * a time and Going Guests and their Plus Ones never exceed its Capacity.
 */
export async function lockEvent(tx: Transaction, eventId: string) {
  const [event] = await tx.select({ id: events.id, title: events.title, capacity: events.capacity, waitlistEnabled: events.waitlistEnabled, plusOneLimit: events.plusOneLimit })
    .from(events).where(eq(events.id, eventId)).for('update')
  if (event === undefined) throw new Error(`No Event ${eventId}`)
  return event
}

type LockedEvent = Awaited<ReturnType<typeof lockEvent>>

/** Promotes Waitlisted Guests to Going, earliest first, skipping any who do not fit the spots left with their Plus Ones, and notifies each one. */
export async function promoteWaitlist(tx: Transaction, event: LockedEvent): Promise<void> {
  const waitlisted = await tx.select({ id: guests.id, userId: guests.userId, plusOnes: guests.plusOnes }).from(guests)
    .where(and(eq(guests.eventId, event.id), eq(guests.status, 'Waitlisted')))
    .orderBy(asc(guests.statusChangedAt), asc(guests.id))
  let spotsLeft = await countSpotsLeft(tx, event)
  const promoted = []
  for (const guest of waitlisted) {
    if (!fits(spotsTakenBy(guest.plusOnes), spotsLeft)) continue
    promoted.push(guest)
    if (spotsLeft !== null) spotsLeft -= spotsTakenBy(guest.plusOnes)
  }
  if (promoted.length === 0) return

  await tx.update(guests).set({ status: 'Going', statusChangedAt: sql`now()` }).where(inArray(guests.id, promoted.map(({ id }) => id)))
  await notify(tx, promoted.map(({ userId }) => userId), {
    kind: 'Waitlist promotion', eventId: event.id, text: `A spot opened up at ${event.title}: you're Going`,
  })
}

/** Going spots the Event has left, Plus Ones counted, leaving out those `exceptUserId` and their Plus Ones take; `null` for Unlimited Capacity. */
export async function countSpotsLeft(db: Database | Transaction, event: { id: string, capacity: number | null }, exceptUserId?: string): Promise<number | null> {
  if (event.capacity === null) return null
  return Math.max(0, event.capacity - await countSpotsTaken(db, event.id, exceptUserId))
}

/** Going spots the Event's Going Guests and their Plus Ones take, leaving out those `exceptUserId` and their Plus Ones take. */
export async function countSpotsTaken(db: Database | Transaction, eventId: string, exceptUserId?: string): Promise<number> {
  const [taken] = await db.select({ spots: sql<number>`coalesce(sum(1 + ${guests.plusOnes}), 0)::int` }).from(guests)
    .where(and(eq(guests.eventId, eventId), eq(guests.status, 'Going'), exceptUserId === undefined ? undefined : ne(guests.userId, exceptUserId)))
  return taken?.spots ?? 0
}

/** A Guest takes one Going spot, and one more for each Plus One. */
const spotsTakenBy = (plusOnes: number) => 1 + plusOnes

const fits = (spots: number, spotsLeft: number | null) => spotsLeft === null || spots <= spotsLeft

/** The User's Guest Status and Plus Ones on the Event, or `null` if they are not its Guest. */
export async function readGuest(db: Database | Transaction, eventId: string, userId: string): Promise<{ status: GuestStatus, plusOnes: number } | null> {
  const [guest] = await db.select({ status: guests.status, plusOnes: guests.plusOnes }).from(guests)
    .where(and(eq(guests.eventId, eventId), eq(guests.userId, userId)))
  return guest ?? null
}

/** The Guest Statuses whose Guests the viewer may see on the Event's Guest List: every one for its Hosts, else per its Guest List Display. */
export function guestStatusesShownTo({ viewerRole, guestListDisplay }: Pick<Event, 'viewerRole' | 'guestListDisplay'>): readonly GuestStatus[] {
  if (viewerRole !== null) return GUEST_STATUSES
  return GUEST_STATUSES_SHOWN[guestListDisplay]
}

/** Pending and Declined Guests are for Hosts only, whatever the Guest List Display. */
const GUEST_STATUSES_SHOWN: Record<GuestListDisplay, readonly GuestStatus[]> = {
  'All Guests': ['Invited', 'Going', 'Maybe', 'Can\'t Go', 'Waitlisted'],
  'Going only': ['Going'],
  'Hosts only': [],
}

/** The Event's Guests in `shownStatuses`, by Guest Status, earliest RSVP first. */
export async function readGuestList(db: Database, eventId: string, shownStatuses: readonly GuestStatus[]): Promise<GuestList> {
  if (shownStatuses.length === 0) return { guests: [] }
  const rows = await db.select({ id: users.id, email: users.email, guestStatus: guests.status, plusOnes: guests.plusOnes })
    .from(guests)
    .innerJoin(users, eq(users.id, guests.userId))
    .where(and(eq(guests.eventId, eventId), inArray(guests.status, [...shownStatuses])))
    .orderBy(asc(guests.status), asc(guests.statusChangedAt), asc(guests.id))
  return { guests: rows.map(({ email, ...guest }) => ({ ...guest, displayName: displayNameOf(email) })) }
}

/** The Event's Guest counts per Guest Status, and its first Going then Maybe Guests in `shownStatuses`, earliest RSVP first. */
export async function readGuestListPreview(db: Database, eventId: string, shownStatuses: readonly GuestStatus[]): Promise<GuestListPreview> {
  const rows = await db.select({ status: guests.status, guests: count() }).from(guests).where(eq(guests.eventId, eventId)).groupBy(guests.status)
  const counts = Object.fromEntries(GUEST_STATUSES.map((status) => [status, 0])) as Record<GuestStatus, number>
  for (const row of rows) counts[row.status] = row.guests

  const stacked = await db.select({ id: users.id, email: users.email })
    .from(guests)
    .innerJoin(users, eq(users.id, guests.userId))
    .where(and(eq(guests.eventId, eventId), inArray(guests.status, (['Going', 'Maybe'] as const).filter((status) => shownStatuses.includes(status)))))
    .orderBy(sql`${guests.status} = 'Maybe'`, asc(guests.statusChangedAt), asc(guests.id))
    .limit(AVATAR_STACK_SIZE)
  return { counts, guests: stacked.map(({ id, email }) => ({ id, displayName: displayNameOf(email) })) }
}

/** Users have no names until profile setup; until then a User shows as their email's name. */
export const displayNameOf = (email: string): string => email.slice(0, email.indexOf('@'))
