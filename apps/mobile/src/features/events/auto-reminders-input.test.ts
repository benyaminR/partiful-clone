import { autoRemindersSentNote, readAutoRemindersInput, toAutoRemindersInput, type AutoRemindersInput } from './auto-reminders-input'

const filled: AutoRemindersInput = { isRsvpReminderEnabled: true, daysBefore: '2', isStartReminderEnabled: true, hoursBefore: '3' }

describe('readAutoRemindersInput', () => {
  it('turns the toggles and the typed numbers into the request', () => {
    expect(readAutoRemindersInput(filled)).toEqual({
      isValid: true,
      request: { rsvpReminder: { isEnabled: true, daysBefore: 2 }, startReminder: { isEnabled: true, hoursBefore: 3 } },
    })
  })

  it('reads numbers typed with spaces around them', () => {
    expect(readAutoRemindersInput({ ...filled, daysBefore: ' 7 ', hoursBefore: '24 ' })).toEqual({
      isValid: true,
      request: { rsvpReminder: { isEnabled: true, daysBefore: 7 }, startReminder: { isEnabled: true, hoursBefore: 24 } },
    })
  })

  it('asks for 1 to 14 days when the days are blank, not a whole number or out of range', () => {
    for (const daysBefore of ['', 'two', '1.5', '0', '15']) {
      expect(readAutoRemindersInput({ ...filled, daysBefore })).toEqual({ isValid: false, message: 'Remind to RSVP 1 to 14 days before' })
    }
  })

  it('asks for 1 to 72 hours when the hours are blank, not a whole number or out of range', () => {
    for (const hoursBefore of ['', '3h', '0', '73']) {
      expect(readAutoRemindersInput({ ...filled, hoursBefore })).toEqual({ isValid: false, message: 'Remind Going Guests 1 to 72 hours before' })
    }
  })
})

describe('toAutoRemindersInput', () => {
  it('fills the fields with the Event\'s Auto-Reminders', () => {
    expect(toAutoRemindersInput({
      rsvpReminder: { isEnabled: false, daysBefore: 5, sentAt: null },
      startReminder: { isEnabled: true, hoursBefore: 12, sentAt: null },
    })).toEqual({ isRsvpReminderEnabled: false, daysBefore: '5', isStartReminderEnabled: true, hoursBefore: '12' })
  })
})

describe('autoRemindersSentNote', () => {
  it('says nothing until the Auto-Reminder was sent', () => {
    expect(autoRemindersSentNote(null, 'America/New_York')).toBeNull()
  })

  it('says when it was sent, in the Event timezone', () => {
    expect(autoRemindersSentNote('2027-01-14T17:00:00.000Z', 'America/New_York')).toBe('Sent Thu, Jan 14, 2027 · 12:00 PM EST')
  })
})
