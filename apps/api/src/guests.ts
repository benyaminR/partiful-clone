import { and, asc, count, eq, inArray, sql } from 'drizzle-orm'
import { GUEST_STATUSES, type ApprovalQueue, type GuestListPreview, type GuestStatus, type PendingGuest } from '@partiful-clone/shared'
import type { Transaction } from './custom-fields.ts'
import type { Database } from './database.ts'
import { guests, users } from './schema.ts'

/** The most avatars the guest list preview stacks. */
const AVATAR_STACK_SIZE = 5

/**
 * Records the User's RSVP: makes them a Guest of the Event, or changes their Guest Status.
 * A Pending Guest also keeps `rsvpGuestStatus`, the Guest Status a Host's approval applies.
 */
export async function rsvp(db: Database | Transaction, { eventId, userId, guestStatus, rsvpGuestStatus = null }: {
  eventId: string
  userId: string
  guestStatus: GuestStatus
  rsvpGuestStatus?: GuestStatus | null
}): Promise<void> {
  await db.insert(guests).values({ eventId, userId, status: guestStatus, rsvpGuestStatus })
    .onConflictDoUpdate({ target: [guests.eventId, guests.userId], set: { status: guestStatus, rsvpGuestStatus, statusChangedAt: sql`now()` } })
}

/**
 * The User's Guest Status on the Event, or `null` if they are not its Guest.
 * With `lock`, run in a transaction, their Guest row stays locked until it ends, so no Host decision lands in between.
 */
export async function readGuestStatus(db: Database | Transaction, eventId: string, userId: string, { lock = false } = {}): Promise<GuestStatus | null> {
  const query = db.select({ status: guests.status }).from(guests).where(and(eq(guests.eventId, eventId), eq(guests.userId, userId)))
  const [guest] = lock ? await query.for('update') : await query
  return guest?.status ?? null
}

/** The Event's Guest counts per Guest Status, and its first Going then Maybe Guests, earliest RSVP first. */
export async function readGuestListPreview(db: Database, eventId: string): Promise<GuestListPreview> {
  const rows = await db.select({ status: guests.status, guests: count() }).from(guests).where(eq(guests.eventId, eventId)).groupBy(guests.status)
  const counts = Object.fromEntries(GUEST_STATUSES.map((status) => [status, 0])) as Record<GuestStatus, number>
  for (const row of rows) counts[row.status] = row.guests

  const stacked = await db.select({ id: users.id, email: users.email })
    .from(guests)
    .innerJoin(users, eq(users.id, guests.userId))
    .where(and(eq(guests.eventId, eventId), inArray(guests.status, ['Going', 'Maybe'])))
    .orderBy(sql`${guests.status} = 'Maybe'`, asc(guests.statusChangedAt), asc(guests.id))
    .limit(AVATAR_STACK_SIZE)
  return { counts, guests: stacked.map(({ id, email }) => ({ id, displayName: displayNameOf(email) })) }
}

/**
 * A Host's decision on a Pending Guest: approving applies the Guest Status their RSVP chose, declining makes them Declined.
 * `false` if the User is not a Pending Guest of the Event.
 */
export async function decidePendingGuest(db: Database | Transaction, eventId: string, userId: string, decision: 'approve' | 'decline'): Promise<boolean> {
  const decided = await db.update(guests)
    .set({
      status: decision === 'approve' ? sql`${guests.rsvpGuestStatus}` : 'Declined',
      rsvpGuestStatus: null,
      statusChangedAt: sql`now()`,
    })
    .where(and(eq(guests.eventId, eventId), eq(guests.userId, userId), eq(guests.status, 'Pending')))
    .returning({ id: guests.id })
  return decided.length > 0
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
