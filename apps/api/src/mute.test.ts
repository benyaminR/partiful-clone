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

async function createPublishedEvent(headers: AuthorizationHeaders, payload: object = rooftop) {
  const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload })).json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const mute = (headers: AuthorizationHeaders, eventId: string, isMuted: boolean) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/mute`, headers, payload: { isMuted } })

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const cancel = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/cancel`, headers })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

const inbox = async (headers: AuthorizationHeaders) =>
  notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json())

describe('PUT /events/:id/mute', () => {
  it('starts every viewer with the Event unmuted', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await viewEventPage(host.headers, event.id)).viewerHasMuted).toBe(false)
  })

  it('mutes the Event for a Guest and shows it on their Event page', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await mute(guest.headers, event.id, true)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json()).viewerHasMuted).toBe(true)
    expect((await viewEventPage(guest.headers, event.id)).viewerHasMuted).toBe(true)
    expect((await viewEventPage(host.headers, event.id)).viewerHasMuted).toBe(false)
  })

  it('sends a Guest who muted the Event none of its Notifications, while other Guests still get them', async () => {
    const host = await signUpUser()
    const muted = await signUpUser()
    const other = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(muted.headers, event.id, 'Going')
    await rsvp(other.headers, event.id, 'Going')
    await mute(muted.headers, event.id, true)

    await cancel(host.headers, event.id)

    expect((await inbox(muted.headers)).notifications).toEqual([])
    expect((await inbox(other.headers)).notifications).toMatchObject([{ kind: 'Event cancellation', eventId: event.id }])
  })

  it('sends a Host who muted the Event no approval requests', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers, { ...rooftop, requiresGuestApproval: true })
    await mute(host.headers, event.id, true)

    await rsvp(guest.headers, event.id, 'Going')

    expect((await inbox(host.headers)).notifications).toEqual([])
  })

  it('sends the Event\'s Notifications again once the Guest unmutes it', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')
    await mute(guest.headers, event.id, true)

    const answer = await mute(guest.headers, event.id, false)
    await cancel(host.headers, event.id)

    expect(eventPageSchema.parse(answer.json()).viewerHasMuted).toBe(false)
    expect((await inbox(guest.headers)).notifications).toMatchObject([{ kind: 'Event cancellation', eventId: event.id }])
  })

  it('mutes only that Event', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const muted = await createPublishedEvent(host.headers)
    const other = await createPublishedEvent(host.headers, { ...rooftop, title: 'Game night' })
    await rsvp(guest.headers, muted.id, 'Going')
    await rsvp(guest.headers, other.id, 'Going')
    await mute(guest.headers, muted.id, true)

    await cancel(host.headers, muted.id)
    await cancel(host.headers, other.id)

    expect((await inbox(guest.headers)).notifications).toMatchObject([{ kind: 'Event cancellation', eventId: other.id }])
  })

  it('refuses a viewer who is not a Guest, Host or Cohost of the Event', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await mute(viewer.headers, event.id, true)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'not_a_guest', message: 'RSVP to this Event first' })
  })

  it('rejects a request without a yes or no', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await app.inject({ method: 'PUT', url: `/events/${event.id}/mute`, headers: host.headers, payload: {} })

    expect(answer.statusCode).toBe(400)
  })

  it('answers 404 for an Event that does not exist', async () => {
    const host = await signUpUser()

    expect((await mute(host.headers, randomUUID(), true)).statusCode).toBe(404)
  })
})
