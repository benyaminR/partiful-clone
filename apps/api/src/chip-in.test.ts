import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventPageSchema, eventSchema, paidGuestsSchema, sessionSchema } from '@partiful-clone/shared'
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
  const email = `user-${randomUUID()}@example.com`
  const answer = await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: 'correct-horse', acceptedTerms: true } })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, displayName: email.slice(0, email.indexOf('@')), headers: { authorization: `Bearer ${session.accessToken}` } }
}

const rooftop = { title: 'Rooftop drinks', startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), timezone: 'America/New_York' }

async function createDraftEvent(headers: AuthorizationHeaders) {
  return eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: rooftop })).json())
}

async function createPublishedEvent(headers: AuthorizationHeaders) {
  const event = await createDraftEvent(headers)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const setChipIn = (headers: AuthorizationHeaders, eventId: string, chipIn: object | null) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/chip-in`, headers, payload: { chipIn } })

const setPaidFlag = (headers: AuthorizationHeaders, eventId: string, hasPaid: boolean) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/chip-in/paid`, headers, payload: { hasPaid } })

const listPaidGuests = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/chip-in/paid-guests`, headers })

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

async function addCohost(host: AuthorizationHeaders, eventId: string) {
  const cohost = await signUpUser()
  await rsvp(cohost.headers, eventId, 'Going')
  await app.inject({ method: 'POST', url: `/events/${eventId}/cohosts`, headers: host, payload: { userId: cohost.user.id } })
  return cohost
}

const venmoChipIn = { requirement: 'Required', amount: '25', currency: 'USD', handles: [{ app: 'Venmo', handle: '@ada-l' }] }

describe('PUT /events/:id/chip-in', () => {
  it('starts an Event with no Chip In', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const page = await viewEventPage(host.headers, event.id)

    expect(page.chipIn).toBeNull()
    expect(page.viewerHasPaid).toBe(false)
  })

  it('saves the Host\'s Chip In and shows it, amount in cents, to every Guest on the Event page', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const chipIn = {
      requirement: 'Optional',
      amount: '12.5',
      currency: 'EUR',
      handles: [{ app: 'Revolut', handle: 'adal' }, { app: 'PayPal', handle: 'adalovelace' }, { app: 'Cash App', handle: '$ada' }],
    }

    const answer = await setChipIn(host.headers, event.id, chipIn)

    expect(answer.statusCode).toBe(200)
    const expected = { ...chipIn, amount: '12.50' }
    expect(eventPageSchema.parse(answer.json()).chipIn).toEqual(expected)
    expect((await viewEventPage(guest.headers, event.id)).chipIn).toEqual(expected)
  })

  it('replaces the Chip In when the Host changes it', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setChipIn(host.headers, event.id, venmoChipIn)
    const changed = { requirement: 'Optional', amount: '8.00', currency: 'GBP', handles: [{ app: 'PayPal', handle: 'ada' }] }

    await setChipIn(host.headers, event.id, changed)

    expect((await viewEventPage(host.headers, event.id)).chipIn).toEqual(changed)
  })

  it('turns the Chip In off', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setChipIn(host.headers, event.id, venmoChipIn)

    const answer = await setChipIn(host.headers, event.id, null)

    expect(answer.statusCode).toBe(200)
    expect((await viewEventPage(host.headers, event.id)).chipIn).toBeNull()
  })

  it('clears every Paid Flag when the Chip In is turned off', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setChipIn(host.headers, event.id, venmoChipIn)
    await rsvp(guest.headers, event.id, 'Going')
    await setPaidFlag(guest.headers, event.id, true)

    await setChipIn(host.headers, event.id, null)
    await setChipIn(host.headers, event.id, venmoChipIn)

    expect((await viewEventPage(guest.headers, event.id)).viewerHasPaid).toBe(false)
    expect(paidGuestsSchema.parse((await listPaidGuests(host.headers, event.id)).json()).guests).toEqual([])
  })

  it('keeps the Paid Flags when the Chip In changes', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setChipIn(host.headers, event.id, venmoChipIn)
    await rsvp(guest.headers, event.id, 'Going')
    await setPaidFlag(guest.headers, event.id, true)

    await setChipIn(host.headers, event.id, { ...venmoChipIn, amount: '30' })

    expect((await viewEventPage(guest.headers, event.id)).viewerHasPaid).toBe(true)
  })

  it('lets a Cohost set the Chip In', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const cohost = await addCohost(host.headers, event.id)

    const answer = await setChipIn(cohost.headers, event.id, venmoChipIn)

    expect(answer.statusCode).toBe(200)
    expect((await viewEventPage(host.headers, event.id)).chipIn).toEqual({ ...venmoChipIn, amount: '25.00' })
  })

  it('refuses a Guest', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await setChipIn(guest.headers, event.id, venmoChipIn)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })
    expect((await viewEventPage(host.headers, event.id)).chipIn).toBeNull()
  })

  it('rejects an invalid Chip In with the reason', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await setChipIn(host.headers, event.id, { ...venmoChipIn, currency: 'XYZ' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Pick one of the currencies' })
  })

  it('hides a Draft from everyone but its Hosts', async () => {
    const host = await signUpUser()
    const stranger = await signUpUser()
    const event = await createDraftEvent(host.headers)

    expect((await setChipIn(stranger.headers, event.id, venmoChipIn)).statusCode).toBe(404)
    expect((await setChipIn(host.headers, event.id, venmoChipIn)).statusCode).toBe(200)
  })

  it('needs a signed-in User', async () => {
    const answer = await app.inject({ method: 'PUT', url: `/events/${randomUUID()}/chip-in`, payload: { chipIn: null } })

    expect(answer.statusCode).toBe(401)
  })
})

describe('PUT /events/:id/chip-in/paid', () => {
  it('sets a Guest\'s Paid Flag when they say "I paid", unverified', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setChipIn(host.headers, event.id, venmoChipIn)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await setPaidFlag(guest.headers, event.id, true)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json()).viewerHasPaid).toBe(true)
    expect((await viewEventPage(guest.headers, event.id)).viewerHasPaid).toBe(true)
    expect((await viewEventPage(host.headers, event.id)).viewerHasPaid).toBe(false)
  })

  it('clears the Paid Flag when the Guest takes it back', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setChipIn(host.headers, event.id, venmoChipIn)
    await rsvp(guest.headers, event.id, 'Maybe')
    await setPaidFlag(guest.headers, event.id, true)

    const answer = await setPaidFlag(guest.headers, event.id, false)

    expect(eventPageSchema.parse(answer.json()).viewerHasPaid).toBe(false)
  })

  it('refuses a User who is not a Guest of the Event', async () => {
    const host = await signUpUser()
    const stranger = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setChipIn(host.headers, event.id, venmoChipIn)

    const answer = await setPaidFlag(stranger.headers, event.id, true)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'not_a_guest', message: 'RSVP to this Event first' })
  })

  it('refuses when the Event has no Chip In', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await setPaidFlag(guest.headers, event.id, true)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'no_chip_in', message: 'This Event has no Chip In' })
  })

  it('rejects a request without a Paid Flag', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setChipIn(host.headers, event.id, venmoChipIn)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await app.inject({ method: 'PUT', url: `/events/${event.id}/chip-in/paid`, headers: guest.headers, payload: {} })

    expect(answer.statusCode).toBe(400)
  })
})

describe('GET /events/:id/chip-in/paid-guests', () => {
  it('lists the Guests whose Paid Flag is set, earliest first, to the Host', async () => {
    const host = await signUpUser()
    const first = await signUpUser()
    const second = await signUpUser()
    const unpaid = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setChipIn(host.headers, event.id, venmoChipIn)
    for (const guest of [first, second, unpaid]) await rsvp(guest.headers, event.id, 'Going')
    await setPaidFlag(first.headers, event.id, true)
    await setPaidFlag(second.headers, event.id, true)

    const answer = await listPaidGuests(host.headers, event.id)

    expect(answer.statusCode).toBe(200)
    const { guests } = paidGuestsSchema.parse(answer.json())
    expect(guests.map(({ id, displayName }) => ({ id, displayName }))).toEqual([
      { id: first.user.id, displayName: first.displayName },
      { id: second.user.id, displayName: second.displayName },
    ])
  })

  it('drops a Guest who took their Paid Flag back', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await setChipIn(host.headers, event.id, venmoChipIn)
    await rsvp(guest.headers, event.id, 'Going')
    await setPaidFlag(guest.headers, event.id, true)
    await setPaidFlag(guest.headers, event.id, false)

    expect(paidGuestsSchema.parse((await listPaidGuests(host.headers, event.id)).json()).guests).toEqual([])
  })

  it('lets a Cohost see whose Paid Flag is set', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const cohost = await addCohost(host.headers, event.id)

    expect((await listPaidGuests(cohost.headers, event.id)).statusCode).toBe(200)
  })

  it('refuses a Guest', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await listPaidGuests(guest.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })
  })
})
