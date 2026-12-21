import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { activityFeedSchema, eventSchema, notificationInboxSchema, sessionSchema, type GuestStatus } from '@partiful-clone/shared'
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

// Saturday, January 16 2027, 7:00 PM in New York.
const rooftop = {
  title: 'Rooftop drinks',
  startsAt: '2027-01-17T00:00:00.000Z',
  endsAt: '2027-01-17T04:00:00.000Z',
  timezone: 'America/New_York',
  locationText: '1 Main St',
}

async function createDraftEvent(headers: AuthorizationHeaders) {
  return eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: rooftop })).json())
}

async function createPublishedEvent(headers: AuthorizationHeaders) {
  const event = await createDraftEvent(headers)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const editEvent = (headers: AuthorizationHeaders, eventId: string, edits: object) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}`, headers, payload: { ...rooftop, ...edits } })

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: GuestStatus) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

async function signUpGuest(eventId: string, guestStatus: GuestStatus) {
  const guest = await signUpUser()
  await rsvp(guest.headers, eventId, guestStatus)
  return guest
}

const viewActivityFeed = async (headers: AuthorizationHeaders, eventId: string) =>
  activityFeedSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}/activity-feed`, headers })).json())

const readInbox = async (headers: AuthorizationHeaders) =>
  notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json())

describe('Event Change Posts', () => {
  it('posts an Event Change Post to the Activity Feed when the Host changes a Published Event\'s date', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    // Sunday, January 17, same 7:00 PM.
    await editEvent(host.headers, event.id, { startsAt: '2027-01-18T00:00:00.000Z', endsAt: '2027-01-18T04:00:00.000Z' })

    const feed = await viewActivityFeed(host.headers, event.id)
    expect(feed.eventChangePosts).toMatchObject([{ kind: 'Event change', author: { id: host.user.id, displayName: host.displayName }, changes: ['Date'] }])
  })

  it('tells a change of time from a change of date', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    // Same Saturday, 8:00 PM.
    await editEvent(host.headers, event.id, { startsAt: '2027-01-17T01:00:00.000Z' })

    expect((await viewActivityFeed(host.headers, event.id)).eventChangePosts.map(({ changes }) => changes)).toEqual([['Time']])
  })

  it('posts a change of location', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    await editEvent(host.headers, event.id, { locationText: '2 Side St' })

    expect((await viewActivityFeed(host.headers, event.id)).eventChangePosts.map(({ changes }) => changes)).toEqual([['Location']])
  })

  it('posts one Event Change Post naming every change an edit makes', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    // Sunday, January 17, 8:00 PM, elsewhere.
    await editEvent(host.headers, event.id, { startsAt: '2027-01-18T01:00:00.000Z', endsAt: '2027-01-18T04:00:00.000Z', locationText: '2 Side St' })

    expect((await viewActivityFeed(host.headers, event.id)).eventChangePosts.map(({ changes }) => changes)).toEqual([['Date', 'Time', 'Location']])
  })

  it('posts nothing for an edit that changes neither date, time nor location', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    await editEvent(host.headers, event.id, { title: 'Rooftop drinks!', description: 'Bring a jacket' })
    await editEvent(host.headers, event.id, {})

    expect((await viewActivityFeed(host.headers, event.id)).eventChangePosts).toEqual([])
    expect((await readInbox(guest.headers)).notifications).toEqual([])
  })

  it('posts nothing for an edit of a Draft', async () => {
    const host = await signUpUser()
    const event = await createDraftEvent(host.headers)

    await editEvent(host.headers, event.id, { locationText: '2 Side St' })

    expect((await viewActivityFeed(host.headers, event.id)).eventChangePosts).toEqual([])
  })

  it('notifies every Guest once per change, but not the Host who made it', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await signUpGuest(event.id, 'Going')
    const maybe = await signUpGuest(event.id, 'Maybe')
    const cantGo = await signUpGuest(event.id, 'Can\'t Go')

    await editEvent(host.headers, event.id, { locationText: '2 Side St' })
    await editEvent(host.headers, event.id, { locationText: '2 Side St' })
    await editEvent(host.headers, event.id, { locationText: '2 Side St', startsAt: '2027-01-17T01:00:00.000Z' })

    for (const { headers } of [going, maybe, cantGo]) {
      expect((await readInbox(headers)).notifications).toMatchObject([
        { kind: 'Event change', eventId: event.id, text: 'Rooftop drinks: the time changed' },
        { kind: 'Event change', eventId: event.id, text: 'Rooftop drinks: the location changed' },
      ])
    }
    expect((await readInbox(host.headers)).notifications).toEqual([])
    expect((await viewActivityFeed(going.headers, event.id)).eventChangePosts.map(({ changes }) => changes)).toEqual([['Location'], ['Time']])
  })

  it('posts nothing for RSVP changes', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    await rsvp(guest.headers, event.id, 'Maybe')
    await rsvp(guest.headers, event.id, 'Can\'t Go')

    const feed = await viewActivityFeed(host.headers, event.id)
    expect(feed.eventChangePosts).toEqual([])
    expect(feed.comments).toEqual([])
  })
})
