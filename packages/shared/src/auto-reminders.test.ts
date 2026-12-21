import { describe, expect, it } from 'vitest'
import { DEFAULT_AUTO_REMINDERS, autoRemindersRequestSchema, autoRemindersSchema } from './auto-reminders.ts'

const request = {
  rsvpReminder: { isEnabled: true, daysBefore: 2 },
  startReminder: { isEnabled: true, hoursBefore: 3 },
}

describe('autoRemindersRequestSchema', () => {
  it('accepts an RSVP Reminder N days before and a Start Reminder N hours before, each on or off', () => {
    expect(autoRemindersRequestSchema.parse(request)).toEqual(request)
    const off = { rsvpReminder: { isEnabled: false, daysBefore: 1 }, startReminder: { isEnabled: false, hoursBefore: 72 } }
    expect(autoRemindersRequestSchema.parse(off)).toEqual(off)
  })

  it('rejects an RSVP Reminder that is not 1 to 14 whole days before', () => {
    for (const daysBefore of [0, 15, 1.5, -1]) {
      const answer = autoRemindersRequestSchema.safeParse({ ...request, rsvpReminder: { isEnabled: true, daysBefore } })
      expect(answer.error?.issues[0]?.message, String(daysBefore)).toBe('Remind to RSVP 1 to 14 days before')
    }
  })

  it('rejects a Start Reminder that is not 1 to 72 whole hours before', () => {
    for (const hoursBefore of [0, 73, 2.5]) {
      const answer = autoRemindersRequestSchema.safeParse({ ...request, startReminder: { isEnabled: true, hoursBefore } })
      expect(answer.error?.issues[0]?.message, String(hoursBefore)).toBe('Remind Going Guests 1 to 72 hours before')
    }
  })
})

describe('autoRemindersSchema', () => {
  it('accepts the Auto-Reminders with when each was sent, if it was', () => {
    const autoReminders = {
      rsvpReminder: { isEnabled: true, daysBefore: 2, sentAt: '2027-01-13T17:00:00.000Z' },
      startReminder: { isEnabled: true, hoursBefore: 3, sentAt: null },
    }

    expect(autoRemindersSchema.parse(autoReminders)).toEqual(autoReminders)
  })
})

describe('DEFAULT_AUTO_REMINDERS', () => {
  it('starts both Auto-Reminders off, the RSVP Reminder 2 days and the Start Reminder 3 hours before', () => {
    expect(DEFAULT_AUTO_REMINDERS).toEqual({
      rsvpReminder: { isEnabled: false, daysBefore: 2, sentAt: null },
      startReminder: { isEnabled: false, hoursBefore: 3, sentAt: null },
    })
  })
})
