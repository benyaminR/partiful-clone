import { and, asc, count, eq, inArray, ne, sql } from 'drizzle-orm'
import {
  APPROVAL_GUEST_STATUSES, GUEST_STATUSES, type ApprovalQueue, type Event, type GuestList, type GuestListDisplay, type GuestListPreview,
  type GuestStatus, type Answer, type PendingGuest, type RsvpRequest,
} from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { notify, type Transaction } from './notifications.ts'
import { replaceAnswers } from './questionnaire.ts'
import { events, guests, users } from './schema.ts'

/** The most avatars the Guest List Preview stacks. */
const AVATAR_STACK_SIZE = 5

/**
 * What became of an RSVP: recorded, turned away because a Host declined the Guest, turned away because the Guest and
 * their Plus Ones do not fit the Event's Capacity, or turned away because they bring more Plus Ones than the Event's Plus One limit.
 */
export type RsvpOutcome = { kind: 'Recorded' } | { kind: 'Declined' } | { kind: 'Event is full' } | { kind: 'Too many Plus Ones', plusOneLimit: number }

/**
 * Records the User's RSVP: makes them a Guest of the Event, or changes their Guest Status and Plus Ones.
 * On an Event that requires Guest Approval, a Guest's RSVP of Going or Maybe makes them Pending instead, keeping the
 * Guest Status it chose in `rsvpGuestStatus` for a Host's approval to apply, and a new request notifies the Host.
 * A Going Guest who does not fit the Capacity with their Plus Ones is Waitlisted if the Waitlist is on, and otherwise
 * turned away; a Guest already Going keeps their spot rather than lose it to the Waitlist. Any spot the
 * RSVP frees goes to the Waitlist. A recorded RSVP replaces the Guest's answers to the Questionnaire with `answers`, if given.
 */
export async function rsvp(db: Database, { eventId, userId, guestName, isHost, guestStatus, plusOnes, answers }: {
  eventId: string
  userId: string
  /** How the Guest shows in the Host's approval request. */
  guestName: string
  isHost: boolean
  answers: Answer[] | undefined
} & Required<Omit<RsvpRequest, 'answers'>>): Promise<RsvpOutcome> {
  return db.transaction(async (tx) => {
    const event = await lockEvent(tx, eventId)
    if (plusOnes > event.plusOneLimit) return { kind: 'Too many Plus Ones', plusOneLimit: event.plusOneLimit }
    const previous = await readGuest(tx, eventId, userId)
    if (previous?.status === 'Declined') return { kind: 'Declined' }
    const keptPlusOnes = guestStatus === 'Can\'t Go' ? 0 : plusOnes

    if (needsApproval(event, isHost, guestStatus, previous)) {
      await recordGuest(tx, { eventId, userId, status: 'Pending', rsvpGuestStatus: guestStatus, plusOnes: keptPlusOnes }, answers)
      if (previous?.status !== 'Pending') {
        await notify(tx, [event.hostId], { kind: 'Approval request', eventId, text: `${guestName} asked to join ${event.title}` })
      }
      return { kind: 'Recorded' }
    }

    const status = guestStatus === 'Going' ? await placeGoingGuest(tx, event, { userId, plusOnes: keptPlusOnes }, previous) : guestStatus
    if (status === undefined) return { kind: 'Event is full' }

    await recordGuest(tx, { eventId, userId, status, rsvpGuestStatus: null, plusOnes: keptPlusOnes }, answers)
    await promoteWaitlist(tx, event)
    return { kind: 'Recorded' }
  })
}

/** Whether an RSVP of `guestStatus` waits for a Host's approval. Hosts, and Guests a Host already approved, need no approval. */
function needsApproval(event: LockedEvent, isHost: boolean, guestStatus: GuestStatus, previous: { status: GuestStatus } | null): boolean {
  const isApproved = previous !== null && (isApprovalGuestStatus(previous.status) || previous.status === 'Waitlisted')
  return event.requiresGuestApproval && !isHost && isApprovalGuestStatus(guestStatus) && !isApproved
}

/**
 * The Guest Status of a Going RSVP: Going if the Guest fits the Capacity with their Plus Ones, otherwise Waitlisted
 * if the Waitlist is on; `undefined` when the Event is full to them: the Waitlist is off, or they are already Going and
 * keep their spot rather than lose it to the Waitlist.
 */
async function placeGoingGuest(tx: Transaction, event: LockedEvent, guest: { userId: string, plusOnes: number }, previous: { status: GuestStatus } | null): Promise<GuestStatus | undefined> {
  if (fits(spotsTakenBy(guest.plusOnes), await countSpotsLeft(tx, event, guest.userId))) return 'Going'
  if (!event.waitlistEnabled || previous?.status === 'Going') return undefined
  return 'Waitlisted'
}

/** Upserts the Guest, and replaces their answers to the Questionnaire with `answers`, if given. */
async function recordGuest(tx: Transaction, guest: Parameters<typeof upsertGuest>[1], answers: Answer[] | undefined): Promise<void> {
  const guestId = await upsertGuest(tx, guest)
  if (answers !== undefined) await replaceAnswers(tx, guestId, answers)
}

/** Makes the User a Guest of the Event, or changes their Guest, and gives the Guest's id. */
export async function upsertGuest(tx: Transaction, guest: { eventId: string, userId: string, status: GuestStatus, rsvpGuestStatus: GuestStatus | null, plusOnes: number }): Promise<string> {
  const { status, rsvpGuestStatus, plusOnes } = guest
  const [upserted] = await tx.insert(guests).values(guest)
    .onConflictDoUpdate({
      target: [guests.eventId, guests.userId],
      // A Waitlisted Guest who RSVPs Going again keeps their place on the Waitlist.
      set: { status, rsvpGuestStatus, plusOnes, statusChangedAt: sql`case when ${guests.status} = excluded.status then ${guests.statusChangedAt} else now() end` },
    })
    .returning({ id: guests.id })
  return upserted!.id
}

/** Whether an RSVP of `guestStatus` waits for a Host's approval on an Event that requires Guest Approval. */
const isApprovalGuestStatus = (guestStatus: GuestStatus): guestStatus is (typeof APPROVAL_GUEST_STATUSES)[number] =>
  (APPROVAL_GUEST_STATUSES as readonly GuestStatus[]).includes(guestStatus)

/**
 * Locks the Event's row until the transaction ends, so the changes to its Going spots are made one at
 * a time and Going Guests and their Plus Ones never exceed its Capacity.
 */
export async function lockEvent(tx: Transaction, eventId: string) {
  const [event] = await tx.select({
    id: events.id,
    hostId: events.hostId,
    title: events.title,
    capacity: events.capacity,
    waitlistEnabled: events.waitlistEnabled,
    plusOneLimit: events.plusOneLimit,
    requiresGuestApproval: events.requiresGuestApproval,
  }).from(events).where(eq(events.id, eventId)).for('update')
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
export async function readGuest(db: Database | Transaction, eventId: string, userId: string): Promise<{ status: GuestStatus, plusOnes: number, paidAt: Date | null } | null> {
  const [guest] = await db.select({ status: guests.status, plusOnes: guests.plusOnes, paidAt: guests.paidAt }).from(guests)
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

/**
 * A Host's decision on a Pending Guest, of which the Guest is notified: approving applies the Guest Status their RSVP chose,
 * honouring the Capacity as an RSVP does, and declining makes them Declined.
 */
export async function decidePendingGuest(db: Database, eventId: string, userId: string, decision: 'approve' | 'decline'): Promise<'Decided' | 'Not pending' | 'Event is full'> {
  return db.transaction(async (tx) => {
    const event = await lockEvent(tx, eventId)
    const [guest] = await tx.select({ rsvpGuestStatus: guests.rsvpGuestStatus, plusOnes: guests.plusOnes }).from(guests)
      .where(and(eq(guests.eventId, eventId), eq(guests.userId, userId), eq(guests.status, 'Pending')))
    if (guest === undefined) return 'Not pending'

    // Only an RSVP of Going or Maybe makes a Guest Pending, and it is stored with them.
    let status: GuestStatus = decision === 'approve' ? guest.rsvpGuestStatus as GuestStatus : 'Declined'
    if (status === 'Going' && !fits(spotsTakenBy(guest.plusOnes), await countSpotsLeft(tx, event))) {
      if (!event.waitlistEnabled) return 'Event is full'
      status = 'Waitlisted'
    }
    await tx.update(guests).set({ status, rsvpGuestStatus: null, statusChangedAt: sql`now()` })
      .where(and(eq(guests.eventId, eventId), eq(guests.userId, userId)))
    const outcome = decision === 'approve' ? 'approved' : 'declined'
    await notify(tx, [userId], { kind: 'Approval decision', eventId, text: `Your RSVP to ${event.title} was ${outcome}` })
    return 'Decided'
  })
}

/** The Event's Pending Guests, longest Pending first, each with the Guest Status their RSVP chose. */
export async function readApprovalQueue(db: Database, eventId: string): Promise<ApprovalQueue> {
  const rows = await db.select({ id: users.id, email: users.email, rsvpGuestStatus: guests.rsvpGuestStatus, pendingSince: guests.statusChangedAt })
    .from(guests)
    .innerJoin(users, eq(users.id, guests.userId))
    .where(and(eq(guests.eventId, eventId), eq(guests.status, 'Pending')))
    .orderBy(asc(guests.statusChangedAt), asc(guests.id))
  return {
    guests: rows.map(({ id, email, rsvpGuestStatus, pendingSince }) => ({
      id,
      displayName: displayNameOf(email),
      // Only an RSVP of Going or Maybe makes a Guest Pending, and it is stored with them.
      rsvpGuestStatus: rsvpGuestStatus as PendingGuest['rsvpGuestStatus'],
      pendingSince: pendingSince.toISOString(),
    })),
  }
}

/** Users have no names until profile setup; until then a User shows as their email's name. */
export const displayNameOf = (email: string): string => email.slice(0, email.indexOf('@'))
