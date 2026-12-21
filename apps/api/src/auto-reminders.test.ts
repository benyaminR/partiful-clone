import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it, vi } from 'vitest'
import { autoRemindersSchema, eventSchema, notificationInboxSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

type AuthorizationHeaders = Record<string, string>

async function signUpUser() {
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `user-${randomUUID()}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, headers: { authorization: `Bearer ${session.accessToken}` } }
}

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
const fromNow = (milliseconds: number) => new Date(Date.now() + milliseconds).toISOString()

async function createEvent(headers: AuthorizationHeaders, startsAt = fromNow(30 * DAY)) {
  const answer = await app.inject({ method: 'POST', url: '/events', headers, payload: { title: 'Rooftop drinks', startsAt, timezone: 'America/New_York' } })
  return eventSchema.parse(answer.json())
}

async function createPublishedEvent(headers: AuthorizationHeaders, startsAt?: string) {
  const event = await createEvent(headers, startsAt)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const readAutoReminders = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/auto-reminders`, headers })

const setAutoReminders = (headers: AuthorizationHeaders, eventId: string, payload: object) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/auto-reminders`, headers, payload })

const bothOn = { rsvpReminder: { isEnabled: true, daysBefore: 2 }, startReminder: { isEnabled: true, hoursBefore: 3 } }

const defaultAutoReminders = {
  rsvpReminder: { isEnabled: false, daysBefore: 2, sentAt: null },
  startReminder: { isEnabled: false, hoursBefore: 3, sentAt: null },
}

describe('GET and PUT /events/:id/auto-reminders', () => {
  it('starts an Event with both Auto-Reminders off', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await readAutoReminders(host.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toEqual(defaultAutoReminders)
  })

  it('saves the Host\'s Auto-Reminders', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const expected = { rsvpReminder: { isEnabled: true, daysBefore: 5, sentAt: null }, startReminder: { isEnabled: false, hoursBefore: 12, sentAt: null } }

    const answer = await setAutoReminders(host.headers, event.id, { rsvpReminder: { isEnabled: true, daysBefore: 5 }, startReminder: { isEnabled: false, hoursBefore: 12 } })

    expect(answer.statusCode).toBe(200)
    expect(autoRemindersSchema.parse(answer.json())).toEqual(expected)
    expect((await readAutoReminders(host.headers, event.id)).json()).toEqual(expected)
  })

  it('lets a Cohost set the Auto-Reminders, and a Host set those of a Draft', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const cohost = await signUpUser()
    await app.inject({ method: 'POST', url: `/events/${event.id}/rsvp`, headers: cohost.headers, payload: { guestStatus: 'Going' } })
    await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })
    const draft = await createEvent(host.headers)

    expect((await setAutoReminders(cohost.headers, event.id, bothOn)).statusCode).toBe(200)
    expect((await setAutoReminders(host.headers, draft.id, bothOn)).statusCode).toBe(200)
  })

  it('shows and takes the Auto-Reminders only from the Event\'s Hosts', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const NOT_A_HOST = { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' }

    const reading = await readAutoReminders(guest.headers, event.id)
    const saving = await setAutoReminders(guest.headers, event.id, bothOn)

    expect(reading.statusCode).toBe(403)
    expect(reading.json()).toEqual(NOT_A_HOST)
    expect(saving.statusCode).toBe(403)
    expect(saving.json()).toEqual(NOT_A_HOST)
    expect((await readAutoReminders(host.headers, event.id)).json()).toEqual(defaultAutoReminders)
  })

  it('rejects an RSVP Reminder more than 14 days before', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await setAutoReminders(host.headers, event.id, { ...bothOn, rsvpReminder: { isEnabled: true, daysBefore: 15 } })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Remind to RSVP 1 to 14 days before' })
  })

  it('rejects a signed-out request and answers 404 for an id that is not an Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await readAutoReminders({}, event.id)).statusCode).toBe(401)
    expect((await setAutoReminders({}, event.id, bothOn)).statusCode).toBe(401)
    expect((await readAutoReminders(host.headers, randomUUID())).statusCode).toBe(404)
    expect((await setAutoReminders(host.headers, randomUUID(), bothOn)).statusCode).toBe(404)
  })
})

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

/** Makes `userId` an Invited Guest. Inviting has no route yet, so the test writes the Guest itself. */
const addInvitedGuest = (eventId: string, userId: string) =>
  sql`insert into guests (event_id, user_id, status) values (${eventId}, ${userId}, 'Invited')`

const autoRemindersOf = async (headers: AuthorizationHeaders, eventId: string) => autoRemindersSchema.parse((await readAutoReminders(headers, eventId)).json())

/** The Auto-Reminders in the User's inbox, oldest first, as `{ eventId, text }`. */
async function autoRemindersReceived(headers: AuthorizationHeaders) {
  const inbox = notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json())
  return inbox.notifications.filter(({ kind }) => kind === 'Auto-Reminder').reverse().map(({ eventId, text }) => ({ eventId, text }))
}

/**
 * Runs the jobs of APIs over this run's database whose clock is two minutes ahead until `isDone` holds. They send the
 * Auto-Reminders of every Event in the database that fall due within those two minutes, so each test's Auto-Reminders
 * fall due one minute from now, or later than two minutes from now when they must not be sent.
 */
async function runSchedulerTwoMinutesLater(isDone: () => Promise<void>, { apiCount = 1 } = {}) {
  const twoMinutesLater = new Date(Date.now() + 2 * MINUTE)
  const apps = Array.from({ length: apiCount }, () => buildApp({ sql, clock: () => twoMinutesLater }, { schedulerIntervalMs: 20 }))
  try {
    await Promise.all(apps.map((api) => api.ready()))
    await vi.waitFor(isDone, { timeout: 5000, interval: 50 })
  } finally {
    await Promise.all(apps.map((api) => api.close()))
  }
}

const RSVP_REMINDER_TEXT = 'Rooftop drinks is coming up. Will you be there? RSVP now'
const START_REMINDER_TEXT = 'Rooftop drinks starts soon. See you there!'

const rsvpReminderOnly = (daysBefore: number) => ({ rsvpReminder: { isEnabled: true, daysBefore }, startReminder: { isEnabled: false, hoursBefore: 3 } })
const startReminderOnly = (hoursBefore: number) => ({ rsvpReminder: { isEnabled: false, daysBefore: 2 }, startReminder: { isEnabled: true, hoursBefore } })

describe('the scheduler', () => {
  it('reminds the Invited and Maybe Guests to RSVP the chosen number of days before the Event starts', async () => {
    const host = await signUpUser()
    const [invited, maybe, going, cantGo] = await Promise.all([signUpUser(), signUpUser(), signUpUser(), signUpUser()])
    const event = await createPublishedEvent(host.headers, fromNow(2 * DAY + MINUTE))
    await addInvitedGuest(event.id, invited.user.id)
    await rsvp(maybe.headers, event.id, 'Maybe')
    await rsvp(going.headers, event.id, 'Going')
    await rsvp(cantGo.headers, event.id, 'Can\'t Go')
    await setAutoReminders(host.headers, event.id, rsvpReminderOnly(2))

    await runSchedulerTwoMinutesLater(async () => expect(await autoRemindersReceived(invited.headers)).toHaveLength(1))

    expect(await autoRemindersReceived(invited.headers)).toEqual([{ eventId: event.id, text: RSVP_REMINDER_TEXT }])
    expect(await autoRemindersReceived(maybe.headers)).toEqual([{ eventId: event.id, text: RSVP_REMINDER_TEXT }])
    expect(await autoRemindersReceived(going.headers)).toEqual([])
    expect(await autoRemindersReceived(cantGo.headers)).toEqual([])
    expect(await autoRemindersReceived(host.headers)).toEqual([])
    expect((await autoRemindersOf(host.headers, event.id)).rsvpReminder.sentAt).not.toBeNull()
  })

  it('reminds the Going Guests the chosen number of hours before the Event starts', async () => {
    const host = await signUpUser()
    const [invited, maybe, going] = await Promise.all([signUpUser(), signUpUser(), signUpUser()])
    const event = await createPublishedEvent(host.headers, fromNow(5 * HOUR + MINUTE))
    await addInvitedGuest(event.id, invited.user.id)
    await rsvp(maybe.headers, event.id, 'Maybe')
    await rsvp(going.headers, event.id, 'Going')
    await setAutoReminders(host.headers, event.id, startReminderOnly(5))

    await runSchedulerTwoMinutesLater(async () => expect(await autoRemindersReceived(going.headers)).toHaveLength(1))

    expect(await autoRemindersReceived(going.headers)).toEqual([{ eventId: event.id, text: START_REMINDER_TEXT }])
    expect(await autoRemindersReceived(invited.headers)).toEqual([])
    expect(await autoRemindersReceived(maybe.headers)).toEqual([])
    expect((await autoRemindersOf(host.headers, event.id)).startReminder.sentAt).not.toBeNull()
  })

  it('sends no Auto-Reminder to a Guest who muted the Event', async () => {
    const host = await signUpUser()
    const [muted, going] = await Promise.all([signUpUser(), signUpUser()])
    const event = await createPublishedEvent(host.headers, fromNow(5 * HOUR + MINUTE))
    await rsvp(muted.headers, event.id, 'Going')
    await rsvp(going.headers, event.id, 'Going')
    await app.inject({ method: 'PUT', url: `/events/${event.id}/mute`, headers: muted.headers, payload: { isMuted: true } })
    await setAutoReminders(host.headers, event.id, startReminderOnly(5))

    await runSchedulerTwoMinutesLater(async () => expect((await autoRemindersOf(host.headers, event.id)).startReminder.sentAt).not.toBeNull())

    expect(await autoRemindersReceived(going.headers)).toEqual([{ eventId: event.id, text: START_REMINDER_TEXT }])
    expect(await autoRemindersReceived(muted.headers)).toEqual([])
  })

  it('sends each Auto-Reminder once, however often and on however many APIs the scheduler runs', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers, fromNow(HOUR + MINUTE))
    await rsvp(guest.headers, event.id, 'Going')
    await setAutoReminders(host.headers, event.id, startReminderOnly(1))
    const later = await createPublishedEvent(host.headers, fromNow(HOUR + MINUTE))
    await rsvp(guest.headers, later.id, 'Going')

    await runSchedulerTwoMinutesLater(async () => expect(await autoRemindersReceived(guest.headers)).toHaveLength(1), { apiCount: 3 })
    // Turned on only now: once its reminder arrives, the scheduler has run again over the reminder already sent.
    await setAutoReminders(host.headers, later.id, startReminderOnly(1))
    await runSchedulerTwoMinutesLater(async () => expect(await autoRemindersReceived(guest.headers)).toHaveLength(2), { apiCount: 3 })

    expect(await autoRemindersReceived(guest.headers)).toEqual([
      { eventId: event.id, text: START_REMINDER_TEXT },
      { eventId: later.id, text: START_REMINDER_TEXT },
    ])
  })

  it('sends nothing before an Auto-Reminder is due, while it is off, for a Draft or Cancelled Event, once the Event started or once RSVPs closed', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const addInvited = async (eventId: string) => addInvitedGuest(eventId, guest.user.id)

    const notYetDue = await createPublishedEvent(host.headers, fromNow(2 * DAY + 3 * MINUTE))
    await addInvited(notYetDue.id)
    await setAutoReminders(host.headers, notYetDue.id, rsvpReminderOnly(2))

    const off = await createPublishedEvent(host.headers, fromNow(2 * DAY + MINUTE))
    await addInvited(off.id)
    await setAutoReminders(host.headers, off.id, { ...rsvpReminderOnly(2), rsvpReminder: { isEnabled: false, daysBefore: 2 } })

    const draft = await createEvent(host.headers, fromNow(2 * DAY + MINUTE))
    await addInvited(draft.id)
    await setAutoReminders(host.headers, draft.id, rsvpReminderOnly(2))

    const cancelled = await createPublishedEvent(host.headers, fromNow(2 * DAY + MINUTE))
    await addInvited(cancelled.id)
    // Cancelled before its Auto-Reminder is turned on: the schedulers of other test files run over this database too.
    await app.inject({ method: 'POST', url: `/events/${cancelled.id}/cancel`, headers: host.headers })
    await setAutoReminders(host.headers, cancelled.id, rsvpReminderOnly(2))

    const started = await createPublishedEvent(host.headers, fromNow(-HOUR))
    await rsvp(guest.headers, started.id, 'Going')
    await setAutoReminders(host.headers, started.id, startReminderOnly(3))

    const rsvpsClosed = await createPublishedEvent(host.headers, fromNow(2 * DAY + MINUTE))
    await addInvited(rsvpsClosed.id)
    await app.inject({
      method: 'PUT', url: `/events/${rsvpsClosed.id}/rsvp-options`, headers: host.headers,
      payload: { isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: fromNow(-HOUR) },
    })
    await setAutoReminders(host.headers, rsvpsClosed.id, rsvpReminderOnly(2))

    // An Auto-Reminder due alongside them: once it arrives, the scheduler has passed over all the others.
    const due = await createPublishedEvent(host.headers, fromNow(2 * DAY + MINUTE))
    await addInvited(due.id)
    await setAutoReminders(host.headers, due.id, rsvpReminderOnly(2))

    await runSchedulerTwoMinutesLater(async () => expect(await autoRemindersReceived(guest.headers)).toHaveLength(1))

    expect(await autoRemindersReceived(guest.headers)).toEqual([{ eventId: due.id, text: RSVP_REMINDER_TEXT }])
  })

  it('sends no Auto-Reminder while the Event shows Date TBD, and sends it once the Host picks the date', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers, fromNow(5 * HOUR + MINUTE))
    await rsvp(guest.headers, event.id, 'Going')
    const options = [{ startsAt: fromNow(5 * HOUR + MINUTE) }, { startsAt: fromNow(5 * HOUR + 2 * MINUTE) }]
    await app.inject({ method: 'PUT', url: `/events/${event.id}/date-poll`, headers: host.headers, payload: { options } })
    await setAutoReminders(host.headers, event.id, startReminderOnly(5))

    // An Auto-Reminder due alongside it: once it arrives, the scheduler has passed over the Date TBD Event.
    const due = await createPublishedEvent(host.headers, fromNow(5 * HOUR + MINUTE))
    await rsvp(guest.headers, due.id, 'Going')
    await setAutoReminders(host.headers, due.id, startReminderOnly(5))
    await runSchedulerTwoMinutesLater(async () => expect(await autoRemindersReceived(guest.headers)).toHaveLength(1))
    expect(await autoRemindersReceived(guest.headers)).toEqual([{ eventId: due.id, text: START_REMINDER_TEXT }])

    const page = (await app.inject({ method: 'GET', url: `/events/${event.id}`, headers: host.headers })).json()
    await app.inject({ method: 'POST', url: `/events/${event.id}/date-poll/winner`, headers: host.headers, payload: { optionId: page.datePoll.options[0].id } })
    await runSchedulerTwoMinutesLater(async () => expect(await autoRemindersReceived(guest.headers)).toHaveLength(2))

    expect(await autoRemindersReceived(guest.headers)).toEqual([
      { eventId: due.id, text: START_REMINDER_TEXT },
      { eventId: event.id, text: START_REMINDER_TEXT },
    ])
  })
})
