import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it, vi } from 'vitest'
import { eventPageSchema, eventSchema, sessionSchema } from '@partiful-clone/shared'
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
const hoursFromNow = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString()
const minutesFromNow = (minutes: number) => new Date(Date.now() + minutes * MINUTE).toISOString()

/**
 * A second API over this run's database whose clock is two minutes ahead. Its scheduler closes the RSVPs of every Event
 * in the database whose RSVP Deadline falls within those two minutes, so its tests keep their RSVP Deadlines that close.
 */
const buildAppTwoMinutesLater = (options: { schedulerIntervalMs?: number } = {}) => {
  const twoMinutesLater = new Date(Date.now() + 2 * MINUTE)
  return buildApp({ sql, clock: () => twoMinutesLater }, options)
}

const rooftop = { title: 'Rooftop drinks', startsAt: hoursFromNow(24 * 30), timezone: 'America/New_York' }

async function createPublishedEvent(headers: AuthorizationHeaders) {
  const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: rooftop })).json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const setRsvpOptions = (headers: AuthorizationHeaders, eventId: string, payload: object) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/rsvp-options`, headers, payload })

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

const defaultRsvpOptions = { isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null, allowsGuestsToInviteMutuals: false }

const RSVPS_CLOSED = { error: 'rsvps_closed', message: 'This Event isn\'t accepting RSVPs' }

describe('PUT /events/:id/rsvp-options', () => {
  it('starts an Event with Maybe offered, the Classic RSVP Button Style, no RSVP Deadline and Guests not allowed to invite Mutuals', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await viewEventPage(host.headers, event.id)).rsvpOptions).toEqual(defaultRsvpOptions)
  })

  it('saves the Host\'s RSVP Options and shows them on the Event page', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const rsvpOptions = { isMaybeEnabled: false, rsvpButtonStyle: 'Hearts', rsvpDeadline: '2026-12-31T23:00:00-05:00', allowsGuestsToInviteMutuals: true }

    const answer = await setRsvpOptions(host.headers, event.id, rsvpOptions)

    expect(answer.statusCode).toBe(200)
    const expected = { isMaybeEnabled: false, rsvpButtonStyle: 'Hearts', rsvpDeadline: '2027-01-01T04:00:00.000Z', allowsGuestsToInviteMutuals: true }
    expect(eventPageSchema.parse(answer.json()).rsvpOptions).toEqual(expected)
    expect((await viewEventPage(guest.headers, event.id)).rsvpOptions).toEqual(expected)
  })

  it('rejects RSVP Options from a User who is not a Host', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await setRsvpOptions(guest.headers, event.id, { ...defaultRsvpOptions, isMaybeEnabled: false })

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })
    expect((await viewEventPage(host.headers, event.id)).rsvpOptions).toEqual(defaultRsvpOptions)
  })

  it('rejects an RSVP Button Style that is not one of the styles', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await setRsvpOptions(host.headers, event.id, { ...defaultRsvpOptions, rsvpButtonStyle: 'Stars' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Pick one of the RSVP Button Styles' })
  })

  it('rejects a signed-out request and answers 404 for an id that is not an Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await setRsvpOptions({}, event.id, defaultRsvpOptions)).statusCode).toBe(401)
    expect((await setRsvpOptions(host.headers, randomUUID(), defaultRsvpOptions)).statusCode).toBe(404)
  })
})

describe('POST /events/:id/rsvp with Maybe disabled', () => {
  it('rejects an RSVP of Maybe', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setRsvpOptions(host.headers, event.id, { ...defaultRsvpOptions, isMaybeEnabled: false })

    const answer = await rsvp(guest.headers, event.id, 'Maybe')

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'maybe_disabled', message: 'This Event offers only Going and Can\'t Go' })
    expect((await viewEventPage(guest.headers, event.id)).viewerGuestStatus).toBeNull()
  })

  it.each(['Going', 'Can\'t Go'])('still accepts an RSVP of %s', async (guestStatus) => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setRsvpOptions(host.headers, event.id, { ...defaultRsvpOptions, isMaybeEnabled: false })

    expect((await rsvp(guest.headers, event.id, guestStatus)).statusCode).toBe(200)
  })
})

describe('RSVP Deadline', () => {
  it('accepts RSVPs until the RSVP Deadline', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setRsvpOptions(host.headers, event.id, { ...defaultRsvpOptions, rsvpDeadline: hoursFromNow(1) })

    expect((await viewEventPage(guest.headers, event.id)).acceptsRsvps).toBe(true)
    expect((await rsvp(guest.headers, event.id, 'Going')).statusCode).toBe(200)
  })

  it('closes RSVPs straight away when the Host sets an RSVP Deadline that has passed', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await setRsvpOptions(host.headers, event.id, { ...defaultRsvpOptions, rsvpDeadline: hoursFromNow(-1) })

    expect(eventPageSchema.parse(answer.json()).acceptsRsvps).toBe(false)
    const rsvpAnswer = await rsvp(guest.headers, event.id, 'Going')
    expect(rsvpAnswer.statusCode).toBe(409)
    expect(rsvpAnswer.json()).toEqual(RSVPS_CLOSED)
  })

  it('rejects an RSVP once the RSVP Deadline passes, before the scheduler has closed RSVPs', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setRsvpOptions(host.headers, event.id, { ...defaultRsvpOptions, rsvpDeadline: minutesFromNow(1) })
    const appTwoMinutesLater = buildAppTwoMinutesLater()

    try {
      const page = eventPageSchema.parse((await appTwoMinutesLater.inject({ method: 'GET', url: `/events/${event.id}`, headers: guest.headers })).json())
      expect(page.acceptsRsvps).toBe(false)
      const answer = await appTwoMinutesLater.inject({ method: 'POST', url: `/events/${event.id}/rsvp`, headers: guest.headers, payload: { guestStatus: 'Going' } })
      expect(answer.statusCode).toBe(409)
      expect(answer.json()).toEqual(RSVPS_CLOSED)
    } finally {
      await appTwoMinutesLater.close()
    }
  })

  it('reopens RSVPs when the Host moves the RSVP Deadline later', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setRsvpOptions(host.headers, event.id, { ...defaultRsvpOptions, rsvpDeadline: hoursFromNow(-1) })

    await setRsvpOptions(host.headers, event.id, { ...defaultRsvpOptions, rsvpDeadline: hoursFromNow(24) })

    expect((await rsvp(guest.headers, event.id, 'Going')).statusCode).toBe(200)
  })

  it('reopens RSVPs when the Host removes the RSVP Deadline', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setRsvpOptions(host.headers, event.id, { ...defaultRsvpOptions, rsvpDeadline: hoursFromNow(-1) })

    await setRsvpOptions(host.headers, event.id, defaultRsvpOptions)

    expect((await rsvp(guest.headers, event.id, 'Going')).statusCode).toBe(200)
  })
})

describe('the scheduler', () => {
  it('closes RSVPs once the RSVP Deadline passes', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setRsvpOptions(host.headers, event.id, { ...defaultRsvpOptions, rsvpDeadline: minutesFromNow(1) })
    // An API whose clock is two minutes ahead runs its jobs; this file's API, still on the real clock, sees what they did.
    const appTwoMinutesLater = buildAppTwoMinutesLater({ schedulerIntervalMs: 20 })

    try {
      await appTwoMinutesLater.ready()
      await vi.waitFor(async () => expect((await viewEventPage(guest.headers, event.id)).acceptsRsvps).toBe(false), { timeout: 5000, interval: 50 })
    } finally {
      await appTwoMinutesLater.close()
    }
    const answer = await rsvp(guest.headers, event.id, 'Going')
    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual(RSVPS_CLOSED)
  })

  it('leaves open the RSVPs of Events whose RSVP Deadline has not passed', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const later = await createPublishedEvent(host.headers)
    const closing = await createPublishedEvent(host.headers)
    await setRsvpOptions(host.headers, later.id, { ...defaultRsvpOptions, rsvpDeadline: minutesFromNow(3) })
    await setRsvpOptions(host.headers, closing.id, { ...defaultRsvpOptions, rsvpDeadline: minutesFromNow(1) })
    const appTwoMinutesLater = buildAppTwoMinutesLater({ schedulerIntervalMs: 20 })

    try {
      await appTwoMinutesLater.ready()
      await vi.waitFor(async () => expect((await viewEventPage(guest.headers, closing.id)).acceptsRsvps).toBe(false), { timeout: 5000, interval: 50 })
    } finally {
      await appTwoMinutesLater.close()
    }
    expect((await viewEventPage(guest.headers, later.id)).acceptsRsvps).toBe(true)
  })
})
