import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm'
import type { ChipIn, PaidGuests } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { displayNameOf } from './guests.ts'
import { chipIns, guests, users } from './schema.ts'

/** The Event's Chip In, or `null` when it has none. */
export async function readChipIn(db: Database, eventId: string): Promise<ChipIn | null> {
  const [row] = await db.select({ requirement: chipIns.requirement, amount: chipIns.amount, currency: chipIns.currency, handles: chipIns.handles })
    .from(chipIns).where(eq(chipIns.eventId, eventId))
  return row ?? null
}

/**
 * Saves the Event's Chip In, replacing any it had and keeping its Guests' Paid Flags.
 * `null` turns it off and clears those Paid Flags, since a Paid Flag only exists on a Chip In.
 */
export async function saveChipIn(db: Database, eventId: string, chipIn: ChipIn | null): Promise<void> {
  if (chipIn === null) {
    await db.transaction(async (tx) => {
      await tx.delete(chipIns).where(eq(chipIns.eventId, eventId))
      await tx.update(guests).set({ paidAt: null }).where(eq(guests.eventId, eventId))
    })
    return
  }
  await db.insert(chipIns).values({ eventId, ...chipIn })
    .onConflictDoUpdate({ target: chipIns.eventId, set: chipIn })
}

/** Sets or clears the Guest's Paid Flag. Nothing checks that they paid (ADR-0003). Setting it again keeps when it was first set. */
export async function setPaidFlag(db: Database, eventId: string, userId: string, hasPaid: boolean): Promise<void> {
  const ofGuest = and(eq(guests.eventId, eventId), eq(guests.userId, userId))
  if (hasPaid) await db.update(guests).set({ paidAt: new Date() }).where(and(ofGuest, isNull(guests.paidAt)))
  else await db.update(guests).set({ paidAt: null }).where(ofGuest)
}

/** The Event's Guests whose Paid Flag is set, earliest first. */
export async function readPaidGuests(db: Database, eventId: string): Promise<PaidGuests> {
  const rows = await db.select({ id: users.id, email: users.email, paidAt: guests.paidAt })
    .from(guests)
    .innerJoin(users, eq(users.id, guests.userId))
    .where(and(eq(guests.eventId, eventId), isNotNull(guests.paidAt)))
    .orderBy(asc(guests.paidAt), asc(guests.id))
  return {
    // The filter above leaves only rows with a Paid Flag.
    guests: rows.map(({ id, email, paidAt }) => ({ id, displayName: displayNameOf(email), paidAt: paidAt!.toISOString() })),
  }
}
