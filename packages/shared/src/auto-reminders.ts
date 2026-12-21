import { z } from 'zod'

const DAYS_BEFORE_MESSAGE = 'Remind to RSVP 1 to 14 days before'
const HOURS_BEFORE_MESSAGE = 'Remind Going Guests 1 to 72 hours before'

/** The RSVP Reminder: reminds the Invited and Maybe Guests to RSVP, `daysBefore` days before the Event starts. */
const rsvpReminderRequestSchema = z.object({
  isEnabled: z.boolean(),
  daysBefore: z.int({ error: DAYS_BEFORE_MESSAGE }).min(1, { error: DAYS_BEFORE_MESSAGE }).max(14, { error: DAYS_BEFORE_MESSAGE }),
})

/** The Start Reminder: reminds the Going Guests, `hoursBefore` hours before the Event starts. */
const startReminderRequestSchema = z.object({
  isEnabled: z.boolean(),
  hoursBefore: z.int({ error: HOURS_BEFORE_MESSAGE }).min(1, { error: HOURS_BEFORE_MESSAGE }).max(72, { error: HOURS_BEFORE_MESSAGE }),
})

/** `PUT /events/:id/auto-reminders`: a Host's or Cohost's Auto-Reminders for the Event. */
export const autoRemindersRequestSchema = z.object({
  rsvpReminder: rsvpReminderRequestSchema,
  startReminder: startReminderRequestSchema,
})

export type AutoRemindersRequest = z.infer<typeof autoRemindersRequestSchema>

/** When the scheduler sent an Auto-Reminder; `null` until it has. Each is sent once. */
const sentAtSchema = z.iso.datetime().nullable()

/** `GET` and `PUT /events/:id/auto-reminders`: an Event's Auto-Reminders and when each was sent. Hosts and Cohosts only. */
export const autoRemindersSchema = z.object({
  rsvpReminder: rsvpReminderRequestSchema.extend({ sentAt: sentAtSchema }),
  startReminder: startReminderRequestSchema.extend({ sentAt: sentAtSchema }),
})

export type AutoReminders = z.infer<typeof autoRemindersSchema>

/** A new Event's Auto-Reminders: both off until a Host turns them on. */
export const DEFAULT_AUTO_REMINDERS: AutoReminders = {
  rsvpReminder: { isEnabled: false, daysBefore: 2, sentAt: null },
  startReminder: { isEnabled: false, hoursBefore: 3, sentAt: null },
}
