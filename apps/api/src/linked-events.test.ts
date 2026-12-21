import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { linkedEventsSchema, communityPageSchema, communityPhotosSchema, eventPageSchema, eventSchema, photoSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { createObjectStorage } from './object-storage.ts'

const { sql } = createDatabase(inject('databaseUrl'))
let now = new Date('2027-01-01T12:00:00Z')
const app = buildApp({ sql, objectStorage: createObjectStorage(inject('objectStorage')), clock: () => now })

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

const longRun = { title: 'Sunday long run', startsAt: '2027-01-17T09:00:00-05:00', timezone: 'America/New_York' }

async function createEvent(headers: AuthorizationHeaders, details: object = {}) {
  const answer = await app.inject({ method: 'POST', url: '/events', headers, payload: { ...longRun, ...details } })
  expect(answer.statusCode).toBe(201)
  return eventSchema.parse(answer.json())
}

async function createPublishedEvent(headers: AuthorizationHeaders, details: object = {}) {
  const event = await createEvent(headers, details)
  expect((await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })).statusCode).toBe(200)
  return event
}

async function createCommunity(headers: AuthorizationHeaders, payload: object = { name: 'Brooklyn Runners' }) {
  const answer = await app.inject({ method: 'POST', url: '/communities', headers, payload })
  expect(answer.statusCode).toBe(201)
  return communityPageSchema.parse(answer.json())
}

const inviteTokenOf = (community: { inviteLink: string | null }) => new URL(community.inviteLink!).searchParams.get('invite')!

async function joinCommunity(headers: AuthorizationHeaders, community: { id: string, inviteLink: string | null }) {
  const answer = await app.inject({ method: 'POST', url: `/communities/${community.id}/join`, headers, payload: { inviteToken: inviteTokenOf(community) } })
  expect(answer.statusCode).toBe(200)
}

const linkCommunity = (headers: AuthorizationHeaders, eventId: string, communityId: string | null) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/linked-community`, headers, payload: { communityId } })

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

async function makeCohost(host: { headers: AuthorizationHeaders }, eventId: string, cohost: { user: { id: string }, headers: AuthorizationHeaders }) {
  await rsvp(cohost.headers, eventId, 'Going')
  expect((await app.inject({ method: 'POST', url: `/events/${eventId}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })).statusCode).toBe(200)
}

async function makeAdmin(owner: { headers: AuthorizationHeaders }, community: { id: string, inviteLink: string | null }, admin: { user: { id: string }, headers: AuthorizationHeaders }) {
  await joinCommunity(admin.headers, community)
  const answer = await app.inject({ method: 'PUT', url: `/communities/${community.id}/members/${admin.user.id}`, headers: owner.headers, payload: { role: 'Admin' } })
  expect(answer.statusCode).toBe(200)
}

const viewEventsTab = (headers: AuthorizationHeaders, communityId: string) =>
  app.inject({ method: 'GET', url: `/communities/${communityId}/events`, headers })

const titlesOf = (events: { title: string }[]) => events.map(({ title }) => title)

/** A Community whose Owner hosts a Private Event linked to it, and one Member who was never invited to the Event. */
async function communityWithLinkedEvent(communityDetails: object = { name: 'Brooklyn Runners' }) {
  const owner = await signUpUser()
  const communityMember = await signUpUser()
  const community = await createCommunity(owner.headers, communityDetails)
  await joinCommunity(communityMember.headers, community)
  const event = await createPublishedEvent(owner.headers)
  expect((await linkCommunity(owner.headers, event.id, community.id)).statusCode).toBe(200)
  return { owner, communityMember, community, event }
}

/** The first bytes of a PNG file: enough for the API, which stores images as they come. */
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

async function uploadPhoto(headers: AuthorizationHeaders, eventId: string) {
  const answer = await app.inject({ method: 'POST', url: `/events/${eventId}/album/photos`, headers: { ...headers, 'content-type': 'image/png' }, payload: PNG_BYTES })
  expect(answer.statusCode).toBe(201)
  return photoSchema.parse(answer.json())
}

const viewPhotosTab = (headers: AuthorizationHeaders, communityId: string) =>
  app.inject({ method: 'GET', url: `/communities/${communityId}/photos`, headers })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

describe('PUT /events/:id/linked-community', () => {
  it('links the Event to a Community its Host owns, and its Event page names the Community', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const community = await createCommunity(host.headers)

    const answer = await linkCommunity(host.headers, event.id, community.id)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json()).linkedCommunity).toEqual({ id: community.id, name: 'Brooklyn Runners' })
    expect((await viewEventPage(host.headers, event.id)).linkedCommunity).toEqual({ id: community.id, name: 'Brooklyn Runners' })
  })
})

describe('The Event page\'s Linked Community', () => {
  it('names a Private Community only to its Community Members and the Event\'s Hosts', async () => {
    const { owner, communityMember, community, event } = await communityWithLinkedEvent()
    const guest = await signUpUser()
    await rsvp(guest.headers, event.id, 'Going')

    expect((await viewEventPage(owner.headers, event.id)).linkedCommunity).toEqual({ id: community.id, name: 'Brooklyn Runners' })
    expect((await viewEventPage(communityMember.headers, event.id)).linkedCommunity).toEqual({ id: community.id, name: 'Brooklyn Runners' })
    expect((await viewEventPage(guest.headers, event.id)).linkedCommunity).toBeNull()
  })

  it('names a Public Community to every Guest', async () => {
    const { community, event } = await communityWithLinkedEvent({ name: 'Brooklyn Runners', visibility: 'Public' })
    const guest = await signUpUser()
    await rsvp(guest.headers, event.id, 'Going')

    expect((await viewEventPage(guest.headers, event.id)).linkedCommunity).toEqual({ id: community.id, name: 'Brooklyn Runners' })
  })

  it('names a Private Community to a Cohost who is not one of its Community Members, so they can unlink the Event', async () => {
    const { owner, event, community } = await communityWithLinkedEvent()
    const cohost = await signUpUser()
    await makeCohost(owner, event.id, cohost)

    expect((await viewEventPage(cohost.headers, event.id)).linkedCommunity).toEqual({ id: community.id, name: 'Brooklyn Runners' })
  })
})

describe('Who links an Event to a Community', () => {
  it('lets a Cohost who is an Admin of the Community link the Event', async () => {
    const host = await signUpUser()
    const owner = await signUpUser()
    const cohost = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const community = await createCommunity(owner.headers)
    await makeCohost(host, event.id, cohost)
    await makeAdmin(owner, community, cohost)

    const answer = await linkCommunity(cohost.headers, event.id, community.id)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json()).linkedCommunity).toEqual({ id: community.id, name: 'Brooklyn Runners' })
  })

  it('forbids a Host who is only a Member of the Community', async () => {
    const host = await signUpUser()
    const owner = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const community = await createCommunity(owner.headers)
    await joinCommunity(host.headers, community)

    const answer = await linkCommunity(host.headers, event.id, community.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_community_admin', message: 'Only the Community\'s Owner and Admins can link Events to it' })
    expect((await viewEventPage(host.headers, event.id)).linkedCommunity).toBeNull()
  })

  it('forbids a Cohost who is only a Member of the Community', async () => {
    const host = await signUpUser()
    const owner = await signUpUser()
    const cohost = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const community = await createCommunity(owner.headers)
    await makeCohost(host, event.id, cohost)
    await joinCommunity(cohost.headers, community)

    const answer = await linkCommunity(cohost.headers, event.id, community.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toMatchObject({ error: 'not_a_community_admin' })
  })

  it('forbids the Community\'s Owner who is only a Guest of the Event', async () => {
    const host = await signUpUser()
    const owner = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const community = await createCommunity(owner.headers)
    await rsvp(owner.headers, event.id, 'Going')

    const answer = await linkCommunity(owner.headers, event.id, community.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toMatchObject({ error: 'not_a_host' })
  })

  it('answers 404 for a Community that does not exist', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await linkCommunity(host.headers, event.id, randomUUID())

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toMatchObject({ error: 'community_not_found' })
  })

  it('needs a signed-in User', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await linkCommunity({}, event.id, null)).statusCode).toBe(401)
  })
})

describe('An Event links to at most one Community', () => {
  it('moves the Event to the Community it is linked to last', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const runners = await createCommunity(host.headers)
    const cyclists = await createCommunity(host.headers, { name: 'Queens Cyclists' })
    await linkCommunity(host.headers, event.id, runners.id)

    const answer = await linkCommunity(host.headers, event.id, cyclists.id)

    expect(eventPageSchema.parse(answer.json()).linkedCommunity).toEqual({ id: cyclists.id, name: 'Queens Cyclists' })
  })

  it('unlinks the Event, by any of its Hosts', async () => {
    const host = await signUpUser()
    const cohost = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const community = await createCommunity(host.headers)
    await makeCohost(host, event.id, cohost)
    await linkCommunity(host.headers, event.id, community.id)

    const answer = await linkCommunity(cohost.headers, event.id, null)

    expect(answer.statusCode).toBe(200)
    expect((await viewEventPage(host.headers, event.id)).linkedCommunity).toBeNull()
  })

  it('forbids a Guest, even the Community\'s Owner, to unlink the Event', async () => {
    const host = await signUpUser()
    const owner = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const community = await createCommunity(owner.headers)
    await makeAdmin(owner, community, host)
    await linkCommunity(host.headers, event.id, community.id)
    await rsvp(owner.headers, event.id, 'Going')

    const answer = await linkCommunity(owner.headers, event.id, null)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toMatchObject({ error: 'not_a_host' })
    expect((await viewEventPage(host.headers, event.id)).linkedCommunity).toEqual({ id: community.id, name: 'Brooklyn Runners' })
  })

  it('leaves the Event\'s Visibility as it was', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const community = await createCommunity(host.headers, { name: 'Brooklyn Runners', visibility: 'Public' })

    const answer = await linkCommunity(host.headers, event.id, community.id)

    expect(eventPageSchema.parse(answer.json()).visibility).toBe('Private')
  })

  it('does not link a Clone of a Linked Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const community = await createCommunity(host.headers)
    await linkCommunity(host.headers, event.id, community.id)

    const clone = await app.inject({ method: 'POST', url: `/events/${event.id}/clone`, headers: host.headers })

    expect((await viewEventPage(host.headers, eventSchema.parse(clone.json()).id)).linkedCommunity).toBeNull()
  })
})

describe('GET /communities/:id/events', () => {
  it('shows Community Members a Private Linked Event they were never invited to', async () => {
    const { communityMember, community } = await communityWithLinkedEvent()

    const answer = await viewEventsTab(communityMember.headers, community.id)

    expect(answer.statusCode).toBe(200)
    const events = linkedEventsSchema.parse(answer.json())
    expect(titlesOf(events.upcoming)).toEqual(['Sunday long run'])
    expect(events.upcoming[0]).toMatchObject({ visibility: 'Private' })
    expect(events.past).toEqual([])
  })

  it('lets a Community Member RSVP to a Linked Event without a separate invite', async () => {
    const { communityMember, event } = await communityWithLinkedEvent()

    const answer = await rsvp(communityMember.headers, event.id, 'Going')

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json()).viewerGuestStatus).toBe('Going')
  })

  it('lists upcoming Linked Events soonest first and Past ones most recent first', async () => {
    const { owner, communityMember, community } = await communityWithLinkedEvent()
    const linked = async (title: string, startsAt: string) => {
      const event = await createPublishedEvent(owner.headers, { title, startsAt })
      await linkCommunity(owner.headers, event.id, community.id)
    }
    await linked('Track night', '2027-01-10T19:00:00-05:00')
    await linked('Winter 5K', '2026-12-01T09:00:00-05:00')
    await linked('Turkey trot', '2026-11-26T09:00:00-05:00')
    now = new Date('2027-01-05T12:00:00Z')

    const events = linkedEventsSchema.parse((await viewEventsTab(communityMember.headers, community.id)).json())

    now = new Date('2027-01-01T12:00:00Z')
    expect(titlesOf(events.upcoming)).toEqual(['Track night', 'Sunday long run'])
    expect(titlesOf(events.past)).toEqual(['Winter 5K', 'Turkey trot'])
  })

  it('never lists a Draft, an unlinked Event, or another Community\'s Linked Event', async () => {
    const { owner, communityMember, community } = await communityWithLinkedEvent()
    const draft = await createEvent(owner.headers, { title: 'Draft run' })
    await linkCommunity(owner.headers, draft.id, community.id)
    await createPublishedEvent(owner.headers, { title: 'Not linked' })
    const other = await createCommunity(owner.headers, { name: 'Queens Cyclists' })
    const elsewhere = await createPublishedEvent(owner.headers, { title: 'Bike ride' })
    await linkCommunity(owner.headers, elsewhere.id, other.id)

    const events = linkedEventsSchema.parse((await viewEventsTab(communityMember.headers, community.id)).json())

    expect(titlesOf(events.upcoming)).toEqual(['Sunday long run'])
  })

  it('stops listing an Event once it is unlinked', async () => {
    const { owner, communityMember, community, event } = await communityWithLinkedEvent()
    await linkCommunity(owner.headers, event.id, null)

    const events = linkedEventsSchema.parse((await viewEventsTab(communityMember.headers, community.id)).json())

    expect(events.upcoming).toEqual([])
  })

  it('shows a User who is not a Community Member only the Public Linked Events of a Public Community', async () => {
    const { owner, community } = await communityWithLinkedEvent({ name: 'Brooklyn Runners', visibility: 'Public' })
    const publicEvent = await createPublishedEvent(owner.headers, { title: 'Open track night' })
    await app.inject({
      method: 'PUT', url: `/events/${publicEvent.id}/display-and-privacy`, headers: owner.headers,
      payload: { visibility: 'Public', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false },
    })
    await linkCommunity(owner.headers, publicEvent.id, community.id)
    const stranger = await signUpUser()

    const events = linkedEventsSchema.parse((await viewEventsTab(stranger.headers, community.id)).json())

    expect(titlesOf(events.upcoming)).toEqual(['Open track night'])
  })

  it('lists a Cancelled Linked Event', async () => {
    const { owner, communityMember, community, event } = await communityWithLinkedEvent()
    expect((await app.inject({ method: 'POST', url: `/events/${event.id}/cancel`, headers: owner.headers })).statusCode).toBe(200)

    const events = linkedEventsSchema.parse((await viewEventsTab(communityMember.headers, community.id)).json())

    expect(events.upcoming).toMatchObject([{ id: event.id, status: 'Cancelled' }])
  })

  it('stops showing a Private Linked Event to a User who left the Public Community', async () => {
    const { communityMember, community } = await communityWithLinkedEvent({ name: 'Brooklyn Runners', visibility: 'Public' })
    expect((await app.inject({ method: 'DELETE', url: `/communities/${community.id}/members/${communityMember.user.id}`, headers: communityMember.headers })).statusCode).toBe(200)

    const events = linkedEventsSchema.parse((await viewEventsTab(communityMember.headers, community.id)).json())

    expect(events.upcoming).toEqual([])
  })

  it('stops showing a Private Linked Event to a User an Admin removed from the Public Community', async () => {
    const { owner, communityMember, community } = await communityWithLinkedEvent({ name: 'Brooklyn Runners', visibility: 'Public' })
    expect((await app.inject({ method: 'DELETE', url: `/communities/${community.id}/members/${communityMember.user.id}`, headers: owner.headers })).statusCode).toBe(200)

    const events = linkedEventsSchema.parse((await viewEventsTab(communityMember.headers, community.id)).json())

    expect(events.upcoming).toEqual([])
  })

  it('answers 404 to a User who may not see the Private Community', async () => {
    const { community } = await communityWithLinkedEvent()
    const stranger = await signUpUser()

    const answer = await viewEventsTab(stranger.headers, community.id)

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toMatchObject({ error: 'community_not_found' })
  })

  it('needs a signed-in User', async () => {
    const { community } = await communityWithLinkedEvent()

    expect((await viewEventsTab({}, community.id)).statusCode).toBe(401)
  })
})

describe('GET /communities/:id/photos', () => {
  it('gathers the photos of the Linked Events\' Photo Albums, newest first, each with its Event', async () => {
    const { owner, communityMember, community, event } = await communityWithLinkedEvent()
    const trackNight = await createPublishedEvent(owner.headers, { title: 'Track night' })
    await linkCommunity(owner.headers, trackNight.id, community.id)
    const first = await uploadPhoto(owner.headers, event.id)
    await rsvp(communityMember.headers, trackNight.id, 'Going')
    const second = await uploadPhoto(communityMember.headers, trackNight.id)

    const answer = await viewPhotosTab(communityMember.headers, community.id)

    expect(answer.statusCode).toBe(200)
    expect(communityPhotosSchema.parse(answer.json()).photos).toEqual([
      { id: second.id, url: second.url, uploader: second.uploader, uploadedAt: second.uploadedAt, eventId: trackNight.id, eventTitle: 'Track night' },
      { id: first.id, url: first.url, uploader: first.uploader, uploadedAt: first.uploadedAt, eventId: event.id, eventTitle: 'Sunday long run' },
    ])
  })

  it('leaves out the photos of Events that are not linked to the Community', async () => {
    const { owner, communityMember, community, event } = await communityWithLinkedEvent()
    const unlinked = await createPublishedEvent(owner.headers, { title: 'Not linked' })
    await uploadPhoto(owner.headers, unlinked.id)
    await uploadPhoto(owner.headers, event.id)
    await linkCommunity(owner.headers, event.id, null)

    const photos = communityPhotosSchema.parse((await viewPhotosTab(communityMember.headers, community.id)).json()).photos

    expect(photos).toEqual([])
  })

  it('shows a User who is not a Community Member only the photos of Public Linked Events', async () => {
    const { owner, community, event } = await communityWithLinkedEvent({ name: 'Brooklyn Runners', visibility: 'Public' })
    await uploadPhoto(owner.headers, event.id)
    const publicEvent = await createPublishedEvent(owner.headers, { title: 'Open track night' })
    await app.inject({
      method: 'PUT', url: `/events/${publicEvent.id}/display-and-privacy`, headers: owner.headers,
      payload: { visibility: 'Public', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false },
    })
    await linkCommunity(owner.headers, publicEvent.id, community.id)
    const shown = await uploadPhoto(owner.headers, publicEvent.id)
    const stranger = await signUpUser()

    const photos = communityPhotosSchema.parse((await viewPhotosTab(stranger.headers, community.id)).json()).photos

    expect(photos.map(({ id, eventTitle }) => ({ id, eventTitle }))).toEqual([{ id: shown.id, eventTitle: 'Open track night' }])
  })

  it('stops showing the photos of a Private Linked Event to a User an Admin removed from the Community', async () => {
    const { owner, communityMember, community, event } = await communityWithLinkedEvent({ name: 'Brooklyn Runners', visibility: 'Public' })
    await uploadPhoto(owner.headers, event.id)
    expect((await app.inject({ method: 'DELETE', url: `/communities/${community.id}/members/${communityMember.user.id}`, headers: owner.headers })).statusCode).toBe(200)

    const photos = communityPhotosSchema.parse((await viewPhotosTab(communityMember.headers, community.id)).json()).photos

    expect(photos).toEqual([])
  })

  it('answers 404 to a User who may not see the Private Community', async () => {
    const { community } = await communityWithLinkedEvent()
    const stranger = await signUpUser()

    expect((await viewPhotosTab(stranger.headers, community.id)).statusCode).toBe(404)
  })
})
