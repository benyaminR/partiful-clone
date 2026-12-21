import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it, vi } from 'vitest'
import { eventPageSchema, eventSchema, notificationInboxSchema, sessionSchema } from '@partiful-clone/shared'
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
const fromNow = (milliseconds: number) => new Date(Date.now() + milliseconds).toISOString()

async function createEvent(headers: AuthorizationHeaders, startsAt: string) {
  const answer = await app.inject({ method: 'POST', url: '/events', headers, payload: { title: 'Rooftop drinks', startsAt, timezone: 'America/New_York' } })
  expect(answer.statusCode).toBe(201)
  return eventSchema.parse(answer.json())
}

/** A Published Event with `visibility`, starting at `startsAt`. */
async function createPublishedEvent(headers: AuthorizationHeaders, visibility: 'Public' | 'Private', startsAt = fromNow(24 * HOUR)) {
  const event = await createEvent(headers, startsAt)
  expect((await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })).statusCode).toBe(200)
  const privacy = { visibility, guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }
  expect((await app.inject({ method: 'PUT', url: `/events/${event.id}/display-and-privacy`, headers, payload: privacy })).statusCode).toBe(200)
  return event
}

const remindMe = (headers: AuthorizationHeaders, eventId: string) => app.inject({ method: 'PUT', url: `/events/${eventId}/personal-reminder`, headers })

const removePersonalReminder = (headers: AuthorizationHeaders, eventId: string) => app.inject({ method: 'DELETE', url: `/events/${eventId}/personal-reminder`, headers })

const viewEvent = async (headers: AuthorizationHeaders, eventId: string) => {
  const answer = await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })
  expect(answer.statusCode).toBe(200)
  return eventPageSchema.parse(answer.json())
}

describe('PUT and DELETE /events/:id/personal-reminder', () => {
  it('sets a Personal Reminder on a Public Event without making the viewer a Guest', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public')

    const answer = await remindMe(viewer.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json())).toMatchObject({ viewerHasPersonalReminder: true, viewerGuestStatus: null, viewerIsInterested: false })
    expect(await viewEvent(viewer.headers, event.id)).toMatchObject({ viewerHasPersonalReminder: true })
    expect(await viewEvent(host.headers, event.id)).toMatchObject({ viewerHasPersonalReminder: false })
  })

  it('removes the viewer\'s Personal Reminder', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public')
    await remindMe(viewer.headers, event.id)

    const answer = await removePersonalReminder(viewer.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json())).toMatchObject({ viewerHasPersonalReminder: false })
  })

  it('refuses a Personal Reminder on a Private Event, and on an Event that has started', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const privateEvent = await createPublishedEvent(host.headers, 'Private')
    const started = await createPublishedEvent(host.headers, 'Public', fromNow(-HOUR))

    const refusedPrivate = await remindMe(viewer.headers, privateEvent.id)
    const refusedStarted = await remindMe(viewer.headers, started.id)

    expect(refusedPrivate.statusCode).toBe(409)
    expect(refusedPrivate.json()).toEqual({ error: 'not_public', message: 'Only a Published Public Event can remind you' })
    expect(refusedStarted.statusCode).toBe(409)
    expect(refusedStarted.json()).toEqual({ error: 'event_started', message: 'This Event has already started' })
  })

  it('answers 404 for an Event that does not exist and 401 without an access token', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public')

    expect((await remindMe(host.headers, randomUUID())).statusCode).toBe(404)
    expect((await removePersonalReminder(host.headers, randomUUID())).statusCode).toBe(404)
    expect((await remindMe({}, event.id)).statusCode).toBe(401)
    expect((await removePersonalReminder({}, event.id)).statusCode).toBe(401)
  })
})

/** The Personal Reminders in the User's inbox, oldest first, as `{ eventId, text }`. */
async function personalRemindersReceived(headers: AuthorizationHeaders) {
  const inbox = notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json())
  return inbox.notifications.filter(({ kind }) => kind === 'Personal Reminder').reverse().map(({ eventId, text }) => ({ eventId, text }))
}

/**
 * Runs the jobs of APIs over this run's database whose clock is `minutesAhead` minutes ahead until `isDone` holds. They
 * send the Personal Reminders of every Event in the database that fall due within those minutes, so each test's Personal
 * Reminders go to Users only it signed up.
 */
async function runSchedulerAhead(isDone: () => Promise<void>, { apiCount = 1, minutesAhead = 2 } = {}) {
  const later = new Date(Date.now() + minutesAhead * MINUTE)
  const apps = Array.from({ length: apiCount }, () => buildApp({ sql, clock: () => later }, { schedulerIntervalMs: 20 }))
  try {
    await Promise.all(apps.map((api) => api.ready()))
    await vi.waitFor(isDone, { timeout: 5000, interval: 50 })
  } finally {
    await Promise.all(apps.map((api) => api.close()))
  }
}

const PERSONAL_REMINDER_TEXT = 'Rooftop drinks starts soon. You asked us to remind you'

describe('the scheduler', () => {
  it('sends the viewer\'s Personal Reminder one hour before the Event starts, once, however many APIs run the scheduler', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const other = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public', fromNow(HOUR + MINUTE))
    await remindMe(viewer.headers, event.id)

    await runSchedulerAhead(async () => expect(await personalRemindersReceived(viewer.headers)).toHaveLength(1), { apiCount: 3 })
    // Setting it again once sent sends nothing more.
    await remindMe(viewer.headers, event.id)
    // Set only now: once it arrives, the scheduler has run again over the Personal Reminder already sent.
    const later = await createPublishedEvent(host.headers, 'Public', fromNow(HOUR + MINUTE))
    await remindMe(viewer.headers, later.id)
    await runSchedulerAhead(async () => expect(await personalRemindersReceived(viewer.headers)).toHaveLength(2))

    expect(await personalRemindersReceived(viewer.headers)).toEqual([
      { eventId: event.id, text: PERSONAL_REMINDER_TEXT },
      { eventId: later.id, text: PERSONAL_REMINDER_TEXT },
    ])
    expect(await personalRemindersReceived(other.headers)).toEqual([])
    expect(await personalRemindersReceived(host.headers)).toEqual([])
    expect(await viewEvent(viewer.headers, event.id)).toMatchObject({ viewerHasPersonalReminder: true })
  })

  it('sends no Personal Reminder not yet due, removed, or on an Event Cancelled or made Private', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()

    const notYetDue = await createPublishedEvent(host.headers, 'Public', fromNow(HOUR + 3 * MINUTE))
    await remindMe(viewer.headers, notYetDue.id)

    const removed = await createPublishedEvent(host.headers, 'Public', fromNow(HOUR + 2 * MINUTE + 15 * 1000))
    await remindMe(viewer.headers, removed.id)
    await removePersonalReminder(viewer.headers, removed.id)

    const cancelled = await createPublishedEvent(host.headers, 'Public', fromNow(HOUR + 2 * MINUTE + 15 * 1000))
    await remindMe(viewer.headers, cancelled.id)
    await app.inject({ method: 'POST', url: `/events/${cancelled.id}/cancel`, headers: host.headers })

    const madePrivate = await createPublishedEvent(host.headers, 'Public', fromNow(HOUR + 2 * MINUTE + 15 * 1000))
    await remindMe(viewer.headers, madePrivate.id)
    const privacy = { visibility: 'Private', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }
    await app.inject({ method: 'PUT', url: `/events/${madePrivate.id}/display-and-privacy`, headers: host.headers, payload: privacy })

    // A Personal Reminder due alongside them: once it arrives, the scheduler has passed over all the others.
    const due = await createPublishedEvent(host.headers, 'Public', fromNow(HOUR + 2 * MINUTE + 15 * 1000))
    await remindMe(viewer.headers, due.id)

    // Due just beyond the two minutes the schedulers of other test files run ahead, so none of them can claim a Personal Reminder
    // here between its being set and the Event being Cancelled or made Private. Run ahead by less than three minutes: other test
    // files keep RSVP Deadlines and Auto Reminders three minutes off that no scheduler may reach.
    await runSchedulerAhead(async () => expect(await personalRemindersReceived(viewer.headers)).toHaveLength(1), { minutesAhead: 2.5 })

    expect(await personalRemindersReceived(viewer.headers)).toEqual([{ eventId: due.id, text: PERSONAL_REMINDER_TEXT }])
  })
})
