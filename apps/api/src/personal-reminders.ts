import { and, eq, gt, isNull, lte, not, sql } from 'drizzle-orm'
import { PERSONAL_REMINDER_HOURS_BEFORE } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { isEventDateTbd } from './date-poll.ts'
import { notify } from './notifications.ts'
import type { Job } from './scheduler.ts'
import { events, personalReminders } from './schema.ts'

/** Sets the User's Personal Reminder on the Event; setting it again, even once it was sent, changes nothing. */
export async function setPersonalReminder(db: Database, eventId: string, userId: string): Promise<void> {
  await db.insert(personalReminders).values({ eventId, userId }).onConflictDoNothing()
}

/** Removes the User's Personal Reminder from the Event, if they set one. */
export async function removePersonalReminder(db: Database, eventId: string, userId: string): Promise<void> {
  await db.delete(personalReminders).where(and(eq(personalReminders.eventId, eventId), eq(personalReminders.userId, userId)))
}

/** Whether the User set a Personal Reminder on the Event, whether or not it was sent yet. */
export async function hasPersonalReminder(db: Database, eventId: string, userId: string): Promise<boolean> {
  const [row] = await db.select({ userId: personalReminders.userId }).from(personalReminders)
    .where(and(eq(personalReminders.eventId, eventId), eq(personalReminders.userId, userId)))
  return row !== undefined
}

/**
 * The scheduler's job that sends every Personal Reminder due at `now`, `PERSONAL_REMINDER_HOURS_BEFORE` hours before its
 * Event starts, while the Event is Published, Public, has not started and does not show "Date TBD". Marking a Personal
 * Reminder sent and notifying its User happen together, and one already marked sent is passed over, so each is sent once
 * even when several APIs run the scheduler at the same time.
 */
export const sendDuePersonalReminders = (db: Database): Job => ({
  name: 'Send due Personal Reminders',
  async run(now) {
    await db.transaction(async (tx) => {
      const due = await tx.update(personalReminders).set({ sentAt: now }).from(events).where(and(
        eq(personalReminders.eventId, events.id),
        isNull(personalReminders.sentAt),
        eq(events.status, 'Published'),
        eq(events.visibility, 'Public'),
        gt(events.startsAt, now),
        lte(events.startsAt, sql`${now.toISOString()}::timestamptz + make_interval(hours => ${PERSONAL_REMINDER_HOURS_BEFORE})`),
        not(isEventDateTbd(db)),
      )).returning({ userId: personalReminders.userId, eventId: events.id, title: events.title })
      for (const { userId, eventId, title } of due) {
        await notify(tx, [userId], { kind: 'Personal Reminder', eventId, text: `${title} starts soon. You asked us to remind you` })
      }
    })
  },
})
