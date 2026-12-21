import { and, asc, count, eq, inArray, sql } from 'drizzle-orm'
import { GUEST_STATUSES, type GuestListPreview, type GuestStatus } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { guests, users } from './schema.ts'

/** The most avatars the guest list preview stacks. */
const AVATAR_STACK_SIZE = 5

/** Records the User's RSVP: makes them a Guest of the Event, or changes their Guest Status. */
export async function rsvp(db: Database, { eventId, userId, guestStatus }: { eventId: string, userId: string, guestStatus: GuestStatus }): Promise<void> {
  await db.insert(guests).values({ eventId, userId, status: guestStatus })
    .onConflictDoUpdate({ target: [guests.eventId, guests.userId], set: { status: guestStatus, statusChangedAt: sql`now()` } })
}

/** The User's Guest Status on the Event, or `null` if they are not its Guest. */
export async function readGuestStatus(db: Database, eventId: string, userId: string): Promise<GuestStatus | null> {
  const [guest] = await db.select({ status: guests.status }).from(guests).where(and(eq(guests.eventId, eventId), eq(guests.userId, userId)))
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

/** Users have no names until profile setup; until then a User shows as their email's name. */
export const displayNameOf = (email: string): string => email.slice(0, email.indexOf('@'))
