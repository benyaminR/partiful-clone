import { and, eq, isNotNull, lte } from 'drizzle-orm'
import type { RsvpOptions, RsvpOptionsRequest } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import type { Job } from './scheduler.ts'
import { events } from './schema.ts'

/** An Event's RSVP Options, and whether its RSVPs are closed because the RSVP deadline passed. */
export interface RsvpSettings {
  rsvpOptions: RsvpOptions
  /** The flag the scheduler sets once the RSVP deadline passes. */
  areRsvpsClosed: boolean
}

/** The Event's RSVP Options and closed flag. */
export async function readRsvpSettings(db: Database, eventId: string): Promise<RsvpSettings> {
  const [row] = await db.select({
    isMaybeEnabled: events.isMaybeEnabled,
    rsvpButtonStyle: events.rsvpButtonStyle,
    rsvpDeadline: events.rsvpDeadline,
    areRsvpsClosed: events.areRsvpsClosed,
  }).from(events).where(eq(events.id, eventId))
  if (row === undefined) throw new Error(`No Event ${eventId}`)
  return {
    rsvpOptions: { isMaybeEnabled: row.isMaybeEnabled, rsvpButtonStyle: row.rsvpButtonStyle, rsvpDeadline: row.rsvpDeadline?.toISOString() ?? null },
    areRsvpsClosed: row.areRsvpsClosed,
  }
}

/** Saves the Event's RSVP Options. A new RSVP deadline reopens RSVPs, unless it has already passed at `now`. */
export async function saveRsvpOptions(db: Database, eventId: string, { isMaybeEnabled, rsvpButtonStyle, rsvpDeadline }: RsvpOptionsRequest, now: Date): Promise<void> {
  const deadline = rsvpDeadline === null || rsvpDeadline === undefined ? null : new Date(rsvpDeadline)
  await db.update(events).set({
    isMaybeEnabled,
    rsvpButtonStyle,
    rsvpDeadline: deadline,
    areRsvpsClosed: deadline !== null && deadline <= now,
  }).where(eq(events.id, eventId))
}

/** Whether the Event's RSVPs are closed at `now`: the scheduler closed them, or the RSVP deadline has passed since it last ran. */
export const isPastRsvpDeadline = ({ rsvpOptions, areRsvpsClosed }: RsvpSettings, now: Date): boolean =>
  areRsvpsClosed || (rsvpOptions.rsvpDeadline !== null && new Date(rsvpOptions.rsvpDeadline) <= now)

/** The scheduler's job that closes the RSVPs of every Event whose RSVP deadline has passed. */
export const closeRsvpsPastDeadline = (db: Database): Job => ({
  name: 'Close RSVPs past their deadline',
  async run(now) {
    await db.update(events).set({ areRsvpsClosed: true })
      .where(and(eq(events.areRsvpsClosed, false), isNotNull(events.rsvpDeadline), lte(events.rsvpDeadline, now)))
  },
})
