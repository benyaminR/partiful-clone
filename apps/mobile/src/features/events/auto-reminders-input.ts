import { autoRemindersRequestSchema, formatEventTime, type AutoReminders, type AutoRemindersRequest } from '@partiful-clone/shared'
import type { InputReading } from '@/features/auth/auth-input'

/** What the Auto-Reminders screen's fields hold: a toggle and the typed number of days or hours for each Auto-Reminder. */
export interface AutoRemindersInput {
  isRsvpReminderEnabled: boolean
  daysBefore: string
  isStartReminderEnabled: boolean
  hoursBefore: string
}

/** A typed whole number, or `NaN` for anything else, which the API's contract then rejects. */
const readWholeNumber = (typed: string): number => (/^\d+$/.test(typed.trim()) ? Number(typed.trim()) : Number.NaN)

/** The fields checked against the API's contract: the request to send, or the first problem to show. */
export function readAutoRemindersInput(input: AutoRemindersInput): InputReading<AutoRemindersRequest> {
  const parsed = autoRemindersRequestSchema.safeParse({
    rsvpReminder: { isEnabled: input.isRsvpReminderEnabled, daysBefore: readWholeNumber(input.daysBefore) },
    startReminder: { isEnabled: input.isStartReminderEnabled, hoursBefore: readWholeNumber(input.hoursBefore) },
  })
  if (!parsed.success) return { isValid: false, message: parsed.error.issues[0]?.message ?? 'Check your Auto-Reminders' }
  return { isValid: true, request: parsed.data }
}

/** The fields filled with the Event's Auto-Reminders, so a Host can change them. */
export const toAutoRemindersInput = ({ rsvpReminder, startReminder }: AutoReminders): AutoRemindersInput => ({
  isRsvpReminderEnabled: rsvpReminder.isEnabled,
  daysBefore: String(rsvpReminder.daysBefore),
  isStartReminderEnabled: startReminder.isEnabled,
  hoursBefore: String(startReminder.hoursBefore),
})

/** When an Auto-Reminder was sent, in the Event's timezone, or `null` until it has been. */
export const autoRemindersSentNote = (sentAt: string | null, timezone: string): string | null =>
  sentAt === null ? null : `Sent ${formatEventTime({ startsAt: sentAt, endsAt: null, timezone })}`
