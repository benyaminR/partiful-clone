import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { autoRemindersSchema, eventPageSchema, eventSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { createObjectStorage } from './object-storage.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql, objectStorage: createObjectStorage(inject('objectStorage')) })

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

const rooftop = {
  title: 'Rooftop drinks',
  startsAt: '2027-01-15T19:00:00-05:00',
  endsAt: '2027-01-15T23:00:00-05:00',
  timezone: 'America/New_York',
  locationText: '1 Main St, Brooklyn',
  locationCoordinates: { latitude: 40.7, longitude: -73.99 },
  locationCity: 'Brooklyn',
  description: 'Bring a jacket',
  titleFont: 'Fancy',
  theme: 'Sunset',
  effect: 'Confetti',
  capacity: 20,
  waitlistEnabled: true,
  plusOneLimit: 2,
  requiresGuestApproval: true,
  customFields: [{ label: 'Dress code: cozy', icon: 'shirt' }],
  sections: [{ title: 'Parking', body: 'Street parking only' }],
}

async function createPublishedEvent(headers: AuthorizationHeaders, payload: object = rooftop) {
  const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload })).json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

/** The first bytes of a PNG file: enough for the API, which stores images as they come. */
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

const cloneEvent = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/clone`, headers })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

describe('POST /events/:id/clone', () => {
  it('makes a new Draft hosted by the Host, with the Event\'s details', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await cloneEvent(host.headers, event.id)

    expect(answer.statusCode).toBe(201)
    const clone = eventSchema.parse(answer.json())
    expect(clone.id).not.toBe(event.id)
    expect(clone).toMatchObject({
      status: 'Draft',
      viewerRole: 'Host',
      host: { id: host.user.id },
      title: 'Rooftop drinks',
      startsAt: '2027-01-16T00:00:00.000Z',
      endsAt: '2027-01-16T04:00:00.000Z',
      timezone: 'America/New_York',
      locationText: '1 Main St, Brooklyn',
      locationCoordinates: { latitude: 40.7, longitude: -73.99 },
      locationCity: 'Brooklyn',
      description: 'Bring a jacket',
      titleFont: 'Fancy',
      theme: 'Sunset',
      effect: 'Confetti',
      capacity: 20,
      waitlistEnabled: true,
      plusOneLimit: 2,
      requiresGuestApproval: true,
    })
    const page = await viewEventPage(host.headers, clone.id)
    expect(page.customFields).toEqual([{ label: 'Dress code: cozy', icon: 'shirt', url: null }])
    expect(page.sections).toEqual([{ title: 'Parking', body: 'Street parking only' }])
  })

  it('copies the Event\'s settings: Cover, RSVP Options, Display & Privacy, Chip In, Questionnaire, Ticket Tiers and Auto-Reminders', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await app.inject({ method: 'PUT', url: `/events/${event.id}/cover`, headers: host.headers, payload: { posterId: 'birthday-balloons' } })
    await app.inject({
      method: 'PUT', url: `/events/${event.id}/rsvp-options`, headers: host.headers,
      payload: { isMaybeEnabled: false, rsvpButtonStyle: 'Hearts', rsvpDeadline: '2027-01-14T12:00:00Z', allowsGuestsToInviteMutuals: true },
    })
    await app.inject({
      method: 'PUT', url: `/events/${event.id}/display-and-privacy`, headers: host.headers,
      payload: { visibility: 'Public', guestListDisplay: 'Going only', isAddressHiddenUntilGoing: true },
    })
    await app.inject({
      method: 'PUT', url: `/events/${event.id}/chip-in`, headers: host.headers,
      payload: { chipIn: { requirement: 'Required', amount: '25', currency: 'USD', handles: [{ app: 'Venmo', handle: '@ada-l' }] } },
    })
    await app.inject({
      method: 'PUT', url: `/events/${event.id}/questionnaire`, headers: host.headers,
      payload: { isEnabled: true, questions: [{ kind: 'Multiple Choice', prompt: 'Main course', isRequired: true, choices: ['Fish', 'Pasta'] }] },
    })
    await app.inject({
      method: 'PUT', url: `/events/${event.id}/ticket-tiers`, headers: host.headers,
      payload: { ticketTiers: [{ name: 'General admission', priceCents: 2500, currency: 'USD', quantity: 50 }] },
    })
    await app.inject({
      method: 'PUT', url: `/events/${event.id}/auto-reminders`, headers: host.headers,
      payload: { rsvpReminder: { isEnabled: true, daysBefore: 5 }, startReminder: { isEnabled: true, hoursBefore: 12 } },
    })

    const clone = eventSchema.parse((await cloneEvent(host.headers, event.id)).json())

    const page = await viewEventPage(host.headers, clone.id)
    expect(page).toMatchObject({
      cover: { kind: 'Poster', posterId: 'birthday-balloons' },
      rsvpOptions: { isMaybeEnabled: false, rsvpButtonStyle: 'Hearts', rsvpDeadline: '2027-01-14T12:00:00.000Z', allowsGuestsToInviteMutuals: true },
      visibility: 'Public',
      guestListDisplay: 'Going only',
      isAddressHiddenUntilGoing: true,
      chipIn: { requirement: 'Required', amount: '25.00', currency: 'USD', handles: [{ app: 'Venmo', handle: '@ada-l' }] },
      questionnaire: { isEnabled: true, questions: [{ kind: 'Multiple Choice', prompt: 'Main course', isRequired: true, choices: ['Fish', 'Pasta'] }] },
      ticketTiers: [{ name: 'General admission', priceCents: 2500, currency: 'USD', quantity: 50, ticketsLeft: 50 }],
    })
    const autoReminders = autoRemindersSchema.parse((await app.inject({ method: 'GET', url: `/events/${clone.id}/auto-reminders`, headers: host.headers })).json())
    expect(autoReminders).toEqual({ rsvpReminder: { isEnabled: true, daysBefore: 5, sentAt: null }, startReminder: { isEnabled: true, hoursBefore: 12, sentAt: null } })
  })

  it('leaves the Event\'s Guests and Cohosts behind', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const cohost = await signUpUser()
    const event = await createPublishedEvent(host.headers, { ...rooftop, requiresGuestApproval: false })
    await rsvp(guest.headers, event.id, 'Going')
    await rsvp(cohost.headers, event.id, 'Going')
    await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })

    const clone = eventSchema.parse((await cloneEvent(host.headers, event.id)).json())

    const page = await viewEventPage(host.headers, clone.id)
    expect(page.guestListPreview.counts.Going).toBe(0)
    expect(page.spotsLeft).toBe(20)
    expect((await app.inject({ method: 'GET', url: `/events/${clone.id}`, headers: cohost.headers })).statusCode).toBe(404)
  })

  it('makes the Cohost who clones the Event the Host of the Clone', async () => {
    const host = await signUpUser()
    const cohost = await signUpUser()
    const event = await createPublishedEvent(host.headers, { ...rooftop, requiresGuestApproval: false })
    await rsvp(cohost.headers, event.id, 'Going')
    await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })

    const answer = await cloneEvent(cohost.headers, event.id)

    expect(answer.statusCode).toBe(201)
    expect(eventSchema.parse(answer.json())).toMatchObject({ status: 'Draft', viewerRole: 'Host', host: { id: cohost.user.id } })
  })

  it('refuses a Guest', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers, { ...rooftop, requiresGuestApproval: false })
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await cloneEvent(guest.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })
  })

  it('answers 404 for an Event that does not exist', async () => {
    const host = await signUpUser()

    expect((await cloneEvent(host.headers, randomUUID())).statusCode).toBe(404)
  })

  it('gives the Clone its own copy of an uploaded Cover, which outlives the original Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await app.inject({ method: 'PUT', url: `/events/${event.id}/cover/upload`, headers: { ...host.headers, 'content-type': 'image/png' }, payload: PNG_BYTES })

    const clone = eventSchema.parse((await cloneEvent(host.headers, event.id)).json())
    await app.inject({ method: 'DELETE', url: `/events/${event.id}`, headers: host.headers })

    expect(clone.cover?.kind).toBe('Upload')
    const image = await app.inject({ method: 'GET', url: (clone.cover as { url: string }).url })
    expect(image.statusCode).toBe(200)
    expect(image.headers['content-type']).toBe('image/png')
    expect(image.rawPayload).toEqual(PNG_BYTES)
  })
})
