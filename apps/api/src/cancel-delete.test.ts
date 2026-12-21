import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventPageSchema, eventSchema, notificationInboxSchema, sessionSchema } from '@partiful-clone/shared'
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

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

async function createEvent(headers: AuthorizationHeaders, payload: object = rooftop) {
  return eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload })).json())
}

async function createPublishedEvent(headers: AuthorizationHeaders, payload: object = rooftop) {
  const event = await createEvent(headers, payload)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const cancel = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/cancel`, headers })

const deleteEvent = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'DELETE', url: `/events/${eventId}`, headers })

const viewEvent = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}`, headers })

const inbox = async (headers: AuthorizationHeaders) =>
  notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json())

/** Makes `userId` an Invited Guest. Inviting has no route yet, so the test writes the Guest itself. */
const addInvitedGuest = (eventId: string, userId: string) =>
  sql`insert into guests (event_id, user_id, status) values (${eventId}, ${userId}, 'Invited')`

const RSVPS_CLOSED = { error: 'rsvps_closed', message: 'This Event isn\'t accepting RSVPs' }
const EVENT_NOT_FOUND = { error: 'event_not_found', message: 'This Event does not exist' }

describe('POST /events/:id/cancel', () => {
  it('moves the Event Status to Cancelled, and the Event page stays viewable', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await cancel(host.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(eventSchema.parse(answer.json()).status).toBe('Cancelled')
    const page = await viewEvent(guest.headers, event.id)
    expect(page.statusCode).toBe(200)
    expect(eventPageSchema.parse(page.json())).toMatchObject({ status: 'Cancelled', acceptsRsvps: false })
  })

  it('blocks further RSVPs', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    await cancel(host.headers, event.id)

    const answer = await rsvp(guest.headers, event.id, 'Maybe')
    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual(RSVPS_CLOSED)
  })

  it('notifies every Guest, whatever their Guest Status', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await signUpUser()
    const cantGo = await signUpUser()
    const invited = await signUpUser()
    const bystander = await signUpUser()
    await rsvp(going.headers, event.id, 'Going')
    await rsvp(cantGo.headers, event.id, 'Can\'t Go')
    await addInvitedGuest(event.id, invited.user.id)

    await cancel(host.headers, event.id)

    for (const guest of [going, cantGo, invited]) {
      const { notifications, unreadCount } = await inbox(guest.headers)
      expect(unreadCount).toBe(1)
      expect(notifications).toMatchObject([
        { kind: 'Event cancellation', eventId: event.id, text: 'Rooftop drinks was cancelled', readAt: null },
      ])
    }
    expect(await inbox(bystander.headers)).toEqual({ notifications: [], unreadCount: 0 })
    expect(await inbox(host.headers)).toEqual({ notifications: [], unreadCount: 0 })
  })

  it('forbids a Guest from cancelling', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await cancel(guest.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })
    expect(eventPageSchema.parse((await viewEvent(guest.headers, event.id)).json()).status).toBe('Published')
  })

  it.each([
    ['a Draft', (headers: AuthorizationHeaders) => createEvent(headers)],
    ['an Event that is already Cancelled', async (headers: AuthorizationHeaders) => {
      const event = await createPublishedEvent(headers)
      await cancel(headers, event.id)
      return event
    }],
  ])('rejects cancelling %s', async (_, setUp) => {
    const host = await signUpUser()
    const event = await setUp(host.headers)

    const answer = await cancel(host.headers, event.id)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'not_published', message: 'Only a Published Event can be cancelled' })
  })

  it('answers 404 to a User who cannot see the Event', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const draft = await createEvent(host.headers)

    expect((await cancel(other.headers, draft.id)).json()).toEqual(EVENT_NOT_FOUND)
    expect((await cancel(other.headers, randomUUID())).statusCode).toBe(404)
  })

  it('rejects a signed-out request', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await cancel({}, event.id)).statusCode).toBe(401)
  })
})

/** The smallest valid PNG: one transparent pixel. */
const PNG_BYTES = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

const homeTab = async (headers: AuthorizationHeaders, tab: string) =>
  (await app.inject({ method: 'GET', url: `/home/${tab}`, headers })).json<{ events: { id: string }[] }>().events.map(({ id }) => id)

describe('DELETE /events/:id', () => {
  it('lets the Host delete the Event, which then no longer exists for anyone', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers, { ...rooftop, startsAt: '2099-01-15T19:00:00-05:00' })
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await deleteEvent(host.headers, event.id)

    expect(answer.statusCode).toBe(204)
    expect((await viewEvent(host.headers, event.id)).json()).toEqual(EVENT_NOT_FOUND)
    expect((await viewEvent(guest.headers, event.id)).json()).toEqual(EVENT_NOT_FOUND)
    expect(await homeTab(host.headers, 'hosting')).toEqual([])
    expect(await homeTab(guest.headers, 'next-up')).toEqual([])
  })

  it('removes its Guests and its uploaded Cover', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')
    const uploaded = await app.inject({
      method: 'PUT', url: `/events/${event.id}/cover/upload`, headers: { ...host.headers, 'content-type': 'image/png' }, payload: PNG_BYTES,
    })
    const { cover } = uploaded.json<{ cover: { url: string } }>()

    await deleteEvent(host.headers, event.id)

    expect((await app.inject({ method: 'GET', url: cover.url })).statusCode).toBe(404)
    expect(await sql`select id from guests where event_id = ${event.id}`).toHaveLength(0)
  })

  it('lets the Host delete a Draft or a Cancelled Event', async () => {
    const host = await signUpUser()
    const draft = await createEvent(host.headers)
    const cancelled = await createPublishedEvent(host.headers)
    await cancel(host.headers, cancelled.id)

    expect((await deleteEvent(host.headers, draft.id)).statusCode).toBe(204)
    expect((await deleteEvent(host.headers, cancelled.id)).statusCode).toBe(204)
  })

  it('keeps the cancellation in a Guest\'s inbox after the Host deletes the Event', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')
    await cancel(host.headers, event.id)

    await deleteEvent(host.headers, event.id)

    expect((await inbox(guest.headers)).notifications).toMatchObject([{ kind: 'Event cancellation', text: 'Rooftop drinks was cancelled' }])
  })

  it('forbids a Guest from deleting the Event', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await deleteEvent(guest.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_the_host', message: 'Only the Event\'s Host can delete it' })
    expect((await viewEvent(guest.headers, event.id)).statusCode).toBe(200)
  })

  it('answers 404 to a User who cannot see the Event', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const draft = await createEvent(host.headers)

    expect((await deleteEvent(other.headers, draft.id)).json()).toEqual(EVENT_NOT_FOUND)
    expect((await deleteEvent(other.headers, 'not-a-uuid')).statusCode).toBe(404)
    expect((await viewEvent(host.headers, draft.id)).statusCode).toBe(200)
  })

  it('rejects a signed-out request', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await deleteEvent({}, event.id)).statusCode).toBe(401)
  })
})
