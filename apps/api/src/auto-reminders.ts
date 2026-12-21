import { and, eq, gt, inArray, isNull, lte, not, or, sql } from 'drizzle-orm'
import { DEFAULT_AUTO_REMINDERS, type AutoReminders, type AutoRemindersRequest, type GuestStatus } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { isEventDateTbd } from './date-poll.ts'
import { notify, type Transaction } from './notifications.ts'
import type { Job } from './scheduler.ts'
import { autoReminders, events, guests } from './schema.ts'

/** The Event's Auto-Reminders and when each was sent; both off until a Host saves them. */
export async function readAutoReminders(db: Database, eventId: string): Promise<AutoReminders> {
  const [row] = await db.select().from(autoReminders).where(eq(autoReminders.eventId, eventId))
  if (row === undefined) return DEFAULT_AUTO_REMINDERS
  return {
    rsvpReminder: { isEnabled: row.isRsvpReminderEnabled, daysBefore: row.rsvpReminderDaysBefore, sentAt: row.rsvpReminderSentAt?.toISOString() ?? null },
    startReminder: { isEnabled: row.isStartReminderEnabled, hoursBefore: row.startReminderHoursBefore, sentAt: row.startReminderSentAt?.toISOString() ?? null },
  }
}

/** Saves the Event's Auto-Reminders. An Auto-Reminder already sent stays sent: each is sent once. */
export async function saveAutoReminders(db: Database, eventId: string, { rsvpReminder, startReminder }: AutoRemindersRequest): Promise<void> {
  const settings = {
    isRsvpReminderEnabled: rsvpReminder.isEnabled,
    rsvpReminderDaysBefore: rsvpReminder.daysBefore,
    isStartReminderEnabled: startReminder.isEnabled,
    startReminderHoursBefore: startReminder.hoursBefore,
  }
  await db.insert(autoReminders).values({ eventId, ...settings })
    .onConflictDoUpdate({ target: autoReminders.eventId, set: settings })
}

/**
 * The scheduler's job that sends every Auto-Reminder due at `now` on a Published Event that has not started and does not
 * show "Date TBD" (its date is only its soonest Date Poll Option's until the Host picks one): the RSVP
 * Reminder (unless RSVPs are closed) to the Invited and Maybe Guests, the Start Reminder to the Going Guests.
 * Marking an Auto-Reminder sent and notifying its Guests happen together, and a reminder already marked sent is passed
 * over, so each is sent once even when several APIs run the scheduler at the same time.
 */
export const sendDueAutoReminders = (db: Database): Job => ({
  name: 'Send due Auto-Reminders',
  async run(now) {
    await db.transaction(async (tx) => {
      const isUpcoming = and(eq(autoReminders.eventId, events.id), eq(events.status, 'Published'), gt(events.startsAt, now), not(isEventDateTbd(db)))

      const dueRsvpReminders = await tx.update(autoReminders).set({ rsvpReminderSentAt: now }).from(events).where(and(
        isUpcoming,
        eq(autoReminders.isRsvpReminderEnabled, true),
        isNull(autoReminders.rsvpReminderSentAt),
        lte(events.startsAt, sql`${now.toISOString()}::timestamptz + make_interval(days => ${autoReminders.rsvpReminderDaysBefore})`),
        eq(events.areRsvpsClosed, false),
        or(isNull(events.rsvpDeadline), gt(events.rsvpDeadline, now)),
      )).returning({ eventId: events.id, title: events.title })
      for (const { eventId, title } of dueRsvpReminders) {
        await notifyGuests(tx, eventId, ['Invited', 'Maybe'], `${title} is coming up. Will you be there? RSVP now`)
      }

      const dueStartReminders = await tx.update(autoReminders).set({ startReminderSentAt: now }).from(events).where(and(
        isUpcoming,
        eq(autoReminders.isStartReminderEnabled, true),
        isNull(autoReminders.startReminderSentAt),
        lte(events.startsAt, sql`${now.toISOString()}::timestamptz + make_interval(hours => ${autoReminders.startReminderHoursBefore})`),
      )).returning({ eventId: events.id, title: events.title })
      for (const { eventId, title } of dueStartReminders) {
        await notifyGuests(tx, eventId, ['Going'], `${title} starts soon. See you there!`)
      }
    })
  },
})

/** Notifies the Event's Guests whose Guest Status is one of `statuses`, except those who muted it. */
async function notifyGuests(tx: Transaction, eventId: string, statuses: GuestStatus[], text: string): Promise<void> {
  const recipients = await tx.select({ userId: guests.userId }).from(guests)
    .where(and(eq(guests.eventId, eventId), inArray(guests.status, statuses)))
  await notify(tx, recipients.map(({ userId }) => userId), { kind: 'Auto-Reminder', eventId, text })
}
