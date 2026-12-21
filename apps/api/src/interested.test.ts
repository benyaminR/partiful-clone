import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventPageSchema, eventSchema, homeEventsResponseSchema, sessionSchema } from '@partiful-clone/shared'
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

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()

async function createEvent(headers: AuthorizationHeaders, details: object = {}) {
  const answer = await app.inject({
    method: 'POST', url: '/events', headers, payload: { title: 'Rooftop drinks', timezone: 'America/New_York', startsAt: hoursFromNow(24), ...details },
  })
  expect(answer.statusCode).toBe(201)
  return eventSchema.parse(answer.json())
}

/** A Published Event with `visibility`. */
async function createPublishedEvent(headers: AuthorizationHeaders, visibility: 'Public' | 'Private', details: object = {}) {
  const event = await createEvent(headers, details)
  expect((await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })).statusCode).toBe(200)
  await setVisibility(headers, event.id, visibility)
  return event
}

async function setVisibility(headers: AuthorizationHeaders, eventId: string, visibility: 'Public' | 'Private') {
  const privacy = { visibility, guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }
  expect((await app.inject({ method: 'PUT', url: `/events/${eventId}/display-and-privacy`, headers, payload: privacy })).statusCode).toBe(200)
}

const starInterested = (headers: AuthorizationHeaders, eventId: string) => app.inject({ method: 'PUT', url: `/events/${eventId}/interested`, headers })

const unstarInterested = (headers: AuthorizationHeaders, eventId: string) => app.inject({ method: 'DELETE', url: `/events/${eventId}/interested`, headers })

const viewEvent = async (headers: AuthorizationHeaders, eventId: string) => {
  const answer = await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })
  expect(answer.statusCode).toBe(200)
  return eventPageSchema.parse(answer.json())
}

const interestedTab = async (headers: AuthorizationHeaders) => {
  const answer = await app.inject({ method: 'GET', url: '/home/interested', headers })
  expect(answer.statusCode).toBe(200)
  return homeEventsResponseSchema.parse(answer.json()).events.map(({ title }) => title)
}

describe('PUT and DELETE /events/:id/interested', () => {
  it('stars a Public Event Interested without making the viewer a Guest', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public')

    const answer = await starInterested(viewer.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json())).toMatchObject({ viewerIsInterested: true, viewerGuestStatus: null })
    expect(await viewEvent(viewer.headers, event.id)).toMatchObject({ viewerIsInterested: true, viewerGuestStatus: null })
    expect((await viewEvent(host.headers, event.id)).guestListPreview.counts).toMatchObject({ Going: 0, Maybe: 0, Invited: 0 })
  })

  it('shows the Event as not Interested to a viewer who has not starred it', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const other = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public')
    await starInterested(other.headers, event.id)

    expect(await viewEvent(viewer.headers, event.id)).toMatchObject({ viewerIsInterested: false })
  })

  it('keeps the star when the viewer RSVPs, and keeps their Guest Status when they unstar it', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public')
    await starInterested(viewer.headers, event.id)
    await app.inject({ method: 'POST', url: `/events/${event.id}/rsvp`, headers: viewer.headers, payload: { guestStatus: 'Going' } })
    expect(await viewEvent(viewer.headers, event.id)).toMatchObject({ viewerIsInterested: true, viewerGuestStatus: 'Going' })

    const answer = await unstarInterested(viewer.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json())).toMatchObject({ viewerIsInterested: false, viewerGuestStatus: 'Going' })
  })

  it('stars an Event once however often the viewer stars it', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public')
    await starInterested(viewer.headers, event.id)

    expect((await starInterested(viewer.headers, event.id)).statusCode).toBe(200)
    expect(await interestedTab(viewer.headers)).toEqual(['Rooftop drinks'])
  })

  it('refuses to star a Private Event or a Draft', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const privateEvent = await createPublishedEvent(host.headers, 'Private')
    const draft = await createEvent(host.headers)
    await setVisibility(host.headers, draft.id, 'Public')

    const answer = await starInterested(guest.headers, privateEvent.id)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'not_public', message: 'Only a Published Public Event can be starred Interested' })
    expect((await starInterested(host.headers, draft.id)).statusCode).toBe(409)
  })

  it('answers 404 for an Event that does not exist and 401 without an access token', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public')

    expect((await starInterested(host.headers, randomUUID())).statusCode).toBe(404)
    expect((await unstarInterested(host.headers, randomUUID())).statusCode).toBe(404)
    expect((await starInterested({}, event.id)).statusCode).toBe(401)
    expect((await unstarInterested({}, event.id)).statusCode).toBe(401)
  })
})

describe('GET /home/interested', () => {
  it('lists the upcoming Public Events the viewer starred, soonest first', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const later = await createPublishedEvent(host.headers, 'Public', { title: 'Later', startsAt: hoursFromNow(48) })
    const sooner = await createPublishedEvent(host.headers, 'Public', { title: 'Sooner', startsAt: hoursFromNow(24) })
    await createPublishedEvent(host.headers, 'Public', { title: 'Not starred' })
    await starInterested(viewer.headers, later.id)
    await starInterested(viewer.headers, sooner.id)

    expect(await interestedTab(viewer.headers)).toEqual(['Sooner', 'Later'])
  })

  it('leaves out the Events the viewer unstarred, and those other Users starred', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const other = await signUpUser()
    const unstarred = await createPublishedEvent(host.headers, 'Public', { title: 'Unstarred' })
    const othersEvent = await createPublishedEvent(host.headers, 'Public', { title: 'Other\'s' })
    await starInterested(viewer.headers, unstarred.id)
    await unstarInterested(viewer.headers, unstarred.id)
    await starInterested(other.headers, othersEvent.id)

    expect(await interestedTab(viewer.headers)).toEqual([])
  })

  it('leaves out a starred Event once it is Past, Cancelled or made Private', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const past = await createPublishedEvent(host.headers, 'Public', { title: 'Past', startsAt: hoursFromNow(-30), endsAt: hoursFromNow(-28) })
    const cancelled = await createPublishedEvent(host.headers, 'Public', { title: 'Cancelled' })
    const madePrivate = await createPublishedEvent(host.headers, 'Public', { title: 'Made Private' })
    for (const event of [past, cancelled, madePrivate]) await starInterested(viewer.headers, event.id)
    expect((await app.inject({ method: 'POST', url: `/events/${cancelled.id}/cancel`, headers: host.headers })).statusCode).toBe(200)
    await setVisibility(host.headers, madePrivate.id, 'Private')

    expect(await interestedTab(viewer.headers)).toEqual([])
  })

  it('rejects a signed-out request', async () => {
    expect((await app.inject({ method: 'GET', url: '/home/interested' })).statusCode).toBe(401)
  })
})

describe('the Host card', () => {
  it('shows whether the viewer Follows the Event\'s Host', async () => {
    const host = await signUpUser()
    const follower = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Public')
    await app.inject({ method: 'PUT', url: `/users/${host.user.id}/follow`, headers: follower.headers })

    expect(await viewEvent(follower.headers, event.id)).toMatchObject({ viewerFollowsHost: true })
    expect(await viewEvent(viewer.headers, event.id)).toMatchObject({ viewerFollowsHost: false })
  })
})
