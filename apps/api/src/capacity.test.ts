import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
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

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

async function createEvent(headers: AuthorizationHeaders, settings: object = {}) {
  const answer = await app.inject({ method: 'POST', url: '/events', headers, payload: { ...rooftop, ...settings } })
  expect(answer.statusCode).toBe(201)
  return eventSchema.parse(answer.json())
}

async function createPublishedEvent(headers: AuthorizationHeaders, settings: object = {}) {
  const event = await createEvent(headers, settings)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const editEvent = (headers: AuthorizationHeaders, eventId: string, settings: object) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}`, headers, payload: { ...rooftop, ...settings } })

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string, plusOnes?: number) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus, plusOnes } })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

const guestStatusOf = async (guest: { headers: AuthorizationHeaders }, eventId: string) =>
  (await viewEventPage(guest.headers, eventId)).viewerGuestStatus

const inbox = async (headers: AuthorizationHeaders) =>
  notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json()).notifications

/** Signs up `count` Users and RSVPs each Going, one after another. */
async function goingGuests(eventId: string, count: number) {
  const guests = []
  for (let index = 0; index < count; index++) {
    const guest = await signUpUser()
    expect((await rsvp(guest.headers, eventId, 'Going')).json()).toMatchObject({ viewerGuestStatus: 'Going' })
    guests.push(guest)
  }
  return guests
}

const EVENT_IS_FULL = { error: 'event_full', message: 'Event is full' }

describe('Capacity, Waitlist and Plus One limit settings', () => {
  it('gives a new Event Unlimited Capacity, no Waitlist and no Plus Ones', async () => {
    const host = await signUpUser()

    expect(await createEvent(host.headers)).toMatchObject({ capacity: null, waitlistEnabled: false, plusOneLimit: 0 })
  })

  it('keeps the Capacity, Waitlist and Plus One limit the Host sets, and lets them change them', async () => {
    const host = await signUpUser()
    const event = await createEvent(host.headers, { capacity: 10, waitlistEnabled: true, plusOneLimit: 2 })
    expect(event).toMatchObject({ capacity: 10, waitlistEnabled: true, plusOneLimit: 2 })

    const edited = await editEvent(host.headers, event.id, { capacity: 25, waitlistEnabled: false, plusOneLimit: 0 })

    expect(edited.statusCode).toBe(200)
    expect(edited.json()).toMatchObject({ capacity: 25, waitlistEnabled: false, plusOneLimit: 0 })
  })

  it('rejects a Capacity below 1', async () => {
    const host = await signUpUser()

    const answer = await app.inject({ method: 'POST', url: '/events', headers: host.headers, payload: { ...rooftop, capacity: 0 } })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Capacity must be at least 1, or Unlimited' })
  })
})

describe('Plus Ones', () => {
  it('records the Plus Ones a Going Guest brings, within the Plus One limit', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers, { plusOneLimit: 2 })

    const answer = await rsvp(guest.headers, event.id, 'Going', 2)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ viewerGuestStatus: 'Going', viewerPlusOnes: 2 })
  })

  it('rejects more Plus Ones than the Event\'s Plus One limit', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers, { plusOneLimit: 1 })

    const answer = await rsvp(guest.headers, event.id, 'Going', 2)

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'too_many_plus_ones', message: 'You can bring up to 1 Plus One' })
    expect(await guestStatusOf(guest, event.id)).toBeNull()
  })

  it('rejects any Plus One when the Event allows none', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await rsvp(guest.headers, event.id, 'Going', 1)

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'too_many_plus_ones', message: 'This Event allows no Plus Ones' })
  })

  it('brings no Plus Ones for a Guest who Can\'t Go', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers, { plusOneLimit: 3 })
    await rsvp(guest.headers, event.id, 'Going', 3)

    const answer = await rsvp(guest.headers, event.id, 'Can\'t Go', 3)

    expect(answer.json()).toMatchObject({ viewerGuestStatus: 'Can\'t Go', viewerPlusOnes: 0 })
  })
})

describe('Capacity', () => {
  it('counts the spots left, Plus Ones included, and none for Unlimited Capacity', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const limited = await createPublishedEvent(host.headers, { capacity: 5, plusOneLimit: 2 })
    const unlimited = await createPublishedEvent(host.headers, { plusOneLimit: 2 })

    await rsvp(guest.headers, limited.id, 'Going', 2)
    await rsvp(guest.headers, unlimited.id, 'Going', 2)

    expect((await viewEventPage(host.headers, limited.id)).spotsLeft).toBe(2)
    expect((await viewEventPage(host.headers, unlimited.id)).spotsLeft).toBeNull()
  })

  it('lets a Going Guest and their Plus Ones fill the last spots exactly', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 4, plusOneLimit: 2 })
    await goingGuests(event.id, 1)
    const guest = await signUpUser()

    const answer = await rsvp(guest.headers, event.id, 'Going', 2)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ viewerGuestStatus: 'Going', spotsLeft: 0 })
  })

  it('turns away a Going RSVP beyond Capacity with "Event is full" when the Waitlist is off', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 2 })
    await goingGuests(event.id, 2)
    const guest = await signUpUser()

    const answer = await rsvp(guest.headers, event.id, 'Going')

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual(EVENT_IS_FULL)
    expect(await guestStatusOf(guest, event.id)).toBeNull()
  })

  it('turns away a Going Guest whose Plus Ones do not fit the spots left', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 3, plusOneLimit: 2 })
    await goingGuests(event.id, 1)
    const guest = await signUpUser()

    const answer = await rsvp(guest.headers, event.id, 'Going', 2)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual(EVENT_IS_FULL)
  })

  it('Waitlists a Going RSVP beyond Capacity when the Waitlist is on', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 2, waitlistEnabled: true })
    await goingGuests(event.id, 2)
    const guest = await signUpUser()

    const answer = await rsvp(guest.headers, event.id, 'Going')

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({
      viewerGuestStatus: 'Waitlisted',
      spotsLeft: 0,
      guestListPreview: { counts: { Going: 2, Waitlisted: 1 } },
    })
  })

  it('takes Maybe and Can\'t Go RSVPs on a full Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 1 })
    await goingGuests(event.id, 1)

    expect((await rsvp((await signUpUser()).headers, event.id, 'Maybe')).statusCode).toBe(200)
    expect((await rsvp((await signUpUser()).headers, event.id, 'Can\'t Go')).statusCode).toBe(200)
  })

  it('keeps a Going Guest Going when their extra Plus Ones do not fit', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 3, waitlistEnabled: true, plusOneLimit: 2 })
    const [guest] = await goingGuests(event.id, 2)

    const answer = await rsvp(guest!.headers, event.id, 'Going', 2)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual(EVENT_IS_FULL)
    expect(await viewEventPage(guest!.headers, event.id)).toMatchObject({ viewerGuestStatus: 'Going', viewerPlusOnes: 0 })
  })

  it('never lets Going Guests and their Plus Ones exceed Capacity, even when RSVPs arrive at once', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 3 })
    const guests = await Promise.all(Array.from({ length: 6 }, () => signUpUser()))

    const answers = await Promise.all(guests.map((guest) => rsvp(guest.headers, event.id, 'Going')))

    expect(answers.map((answer) => answer.statusCode).sort()).toEqual([200, 200, 200, 409, 409, 409])
    expect((await viewEventPage(host.headers, event.id)).guestListPreview.counts.Going).toBe(3)
  })
})

describe('Waitlist promotion', () => {
  it('promotes the earliest Waitlisted Guest to Going when a Going Guest drops out, and notifies them', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 1, waitlistEnabled: true })
    const [going] = await goingGuests(event.id, 1)
    const first = await signUpUser()
    const second = await signUpUser()
    await rsvp(first.headers, event.id, 'Going')
    await rsvp(second.headers, event.id, 'Going')

    await rsvp(going!.headers, event.id, 'Can\'t Go')

    expect(await guestStatusOf(first, event.id)).toBe('Going')
    expect(await guestStatusOf(second, event.id)).toBe('Waitlisted')
    expect((await inbox(first.headers)).map(({ kind, eventId, text }) => ({ kind, eventId, text }))).toEqual([
      { kind: 'Waitlist promotion', eventId: event.id, text: 'A spot opened up at Rooftop drinks: you\'re Going' },
    ])
    expect(await inbox(second.headers)).toEqual([])
  })

  it('skips a Waitlisted Guest whose Plus Ones do not fit and promotes the next one who fits', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 2, waitlistEnabled: true, plusOneLimit: 1 })
    const [going] = await goingGuests(event.id, 2)
    const withPlusOne = await signUpUser()
    const single = await signUpUser()
    await rsvp(withPlusOne.headers, event.id, 'Going', 1)
    await rsvp(single.headers, event.id, 'Going')

    await rsvp(going!.headers, event.id, 'Maybe')

    expect(await guestStatusOf(withPlusOne, event.id)).toBe('Waitlisted')
    expect(await guestStatusOf(single, event.id)).toBe('Going')
  })

  it('promotes as many Waitlisted Guests as the freed spots fit, earliest first', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 3, waitlistEnabled: true, plusOneLimit: 2 })
    const leaving = await signUpUser()
    await rsvp(leaving.headers, event.id, 'Going', 2)
    const waitlisted = [await signUpUser(), await signUpUser(), await signUpUser(), await signUpUser()]
    for (const guest of waitlisted) await rsvp(guest.headers, event.id, 'Going')

    await rsvp(leaving.headers, event.id, 'Can\'t Go')

    expect(await Promise.all(waitlisted.map((guest) => guestStatusOf(guest, event.id)))).toEqual(['Going', 'Going', 'Going', 'Waitlisted'])
  })

  it('promotes when a Going Guest brings fewer Plus Ones', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 3, waitlistEnabled: true, plusOneLimit: 2 })
    const going = await signUpUser()
    await rsvp(going.headers, event.id, 'Going', 2)
    const waitlisted = await signUpUser()
    await rsvp(waitlisted.headers, event.id, 'Going')

    await rsvp(going.headers, event.id, 'Going', 1)

    expect(await guestStatusOf(waitlisted, event.id)).toBe('Going')
    expect((await viewEventPage(host.headers, event.id)).spotsLeft).toBe(0)
  })

  it('keeps a Waitlisted Guest\'s place on the Waitlist when they RSVP Going again', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 1, waitlistEnabled: true })
    const [going] = await goingGuests(event.id, 1)
    const first = await signUpUser()
    const second = await signUpUser()
    await rsvp(first.headers, event.id, 'Going')
    await rsvp(second.headers, event.id, 'Going')
    await rsvp(first.headers, event.id, 'Going')

    await rsvp(going!.headers, event.id, 'Can\'t Go')

    expect(await guestStatusOf(first, event.id)).toBe('Going')
    expect(await guestStatusOf(second, event.id)).toBe('Waitlisted')
  })

  it('promotes Waitlisted Guests when the Host raises the Capacity, and all of them for Unlimited', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 1, waitlistEnabled: true })
    await goingGuests(event.id, 1)
    const waitlisted = [await signUpUser(), await signUpUser(), await signUpUser()]
    for (const guest of waitlisted) await rsvp(guest.headers, event.id, 'Going')

    await editEvent(host.headers, event.id, { capacity: 2, waitlistEnabled: true })
    expect(await Promise.all(waitlisted.map((guest) => guestStatusOf(guest, event.id)))).toEqual(['Going', 'Waitlisted', 'Waitlisted'])

    await editEvent(host.headers, event.id, { capacity: null, waitlistEnabled: true })
    expect(await Promise.all(waitlisted.map((guest) => guestStatusOf(guest, event.id)))).toEqual(['Going', 'Going', 'Going'])
  })

  it('promotes no one when a Waitlisted Guest says they Can\'t Go', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 1, waitlistEnabled: true })
    await goingGuests(event.id, 1)
    const leaving = await signUpUser()
    const staying = await signUpUser()
    await rsvp(leaving.headers, event.id, 'Going')
    await rsvp(staying.headers, event.id, 'Going')

    await rsvp(leaving.headers, event.id, 'Can\'t Go')

    expect(await guestStatusOf(leaving, event.id)).toBe('Can\'t Go')
    expect(await guestStatusOf(staying, event.id)).toBe('Waitlisted')
    expect(await inbox(staying.headers)).toEqual([])
  })
})

describe('Lowering Capacity', () => {
  it('lets the Host lower the Capacity to exactly the spots Going Guests and their Plus Ones take', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 5, plusOneLimit: 1 })
    const guest = await signUpUser()
    await rsvp(guest.headers, event.id, 'Going', 1)

    const answer = await editEvent(host.headers, event.id, { capacity: 2, plusOneLimit: 1 })

    expect(answer.statusCode).toBe(200)
    expect((await viewEventPage(host.headers, event.id)).spotsLeft).toBe(0)
  })

  it('rejects a Capacity below the spots Going Guests and their Plus Ones take, and moves no one to the Waitlist', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 3, waitlistEnabled: true })
    const guests = await goingGuests(event.id, 3)

    const answer = await editEvent(host.headers, event.id, { capacity: 1, waitlistEnabled: true })

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({
      error: 'capacity_below_going',
      message: 'Capacity can\'t be below the 3 spots Going Guests and their Plus Ones already take',
    })
    expect(await Promise.all(guests.map((guest) => guestStatusOf(guest, event.id)))).toEqual(['Going', 'Going', 'Going'])
    expect(await viewEventPage(host.headers, event.id)).toMatchObject({ capacity: 3, spotsLeft: 0 })
  })
})
