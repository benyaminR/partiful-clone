import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventPageSchema, eventSchema, homeEventsResponseSchema, mutualsSchema, notificationInboxSchema, sessionSchema } from '@partiful-clone/shared'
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

/** Signs up a User whose display name sorts after `prefix`'s, so tests can predict the order of Mutuals. */
async function signUpUser(prefix = 'user') {
  const email = `${prefix}-${randomUUID()}@example.com`
  const answer = await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: 'correct-horse', acceptedTerms: true } })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, displayName: email.slice(0, email.indexOf('@')), headers: { authorization: `Bearer ${session.accessToken}` } }
}

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

async function createEvent(headers: AuthorizationHeaders, overrides: Partial<Record<'startsAt' | 'endsAt', string>> = {}) {
  return eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: { ...rooftop, ...overrides } })).json())
}

async function createPublishedEvent(headers: AuthorizationHeaders, overrides: Partial<Record<'startsAt' | 'endsAt', string>> = {}) {
  const event = await createEvent(headers, overrides)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const myMutuals = async (headers: AuthorizationHeaders) =>
  mutualsSchema.parse((await app.inject({ method: 'GET', url: '/me/mutuals', headers })).json()).mutuals

describe('GET /me/mutuals', () => {
  it('lists the Users who were Going to the same Event as the viewer, by display name', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const zed = await signUpUser('zed')
    const amy = await signUpUser('amy')
    const event = await createPublishedEvent(host.headers)
    for (const { headers } of [viewer, zed, amy]) await rsvp(headers, event.id, 'Going')

    expect(await myMutuals(viewer.headers)).toEqual([
      { id: amy.user.id, displayName: amy.displayName },
      { id: zed.user.id, displayName: zed.displayName },
    ])
  })

  it('leaves out Guests who were not Going, and Users Going only to other Events', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const elsewhere = await createPublishedEvent(host.headers)
    await rsvp(viewer.headers, event.id, 'Going')
    for (const guestStatus of ['Maybe', 'Can\'t Go']) await rsvp((await signUpUser()).headers, event.id, guestStatus)
    await rsvp((await signUpUser()).headers, elsewhere.id, 'Going')

    expect(await myMutuals(viewer.headers)).toEqual([])
  })

  it('leaves out Users the viewer shares only an Event they were not Going to', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const going = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(viewer.headers, event.id, 'Maybe')
    await rsvp(going.headers, event.id, 'Going')

    expect(await myMutuals(viewer.headers)).toEqual([])
  })

  it('lists a Mutual once however many Events they shared', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const mutual = await signUpUser()
    for (const event of [await createPublishedEvent(host.headers), await createPublishedEvent(host.headers)]) {
      await rsvp(viewer.headers, event.id, 'Going')
      await rsvp(mutual.headers, event.id, 'Going')
    }

    expect(await myMutuals(viewer.headers)).toEqual([{ id: mutual.user.id, displayName: mutual.displayName }])
    expect(await myMutuals(mutual.headers)).toEqual([{ id: viewer.user.id, displayName: viewer.displayName }])
  })

  it('counts a Host who RSVPed Going to their own Event', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(host.headers, event.id, 'Going')
    await rsvp(viewer.headers, event.id, 'Going')

    expect(await myMutuals(viewer.headers)).toEqual([{ id: host.user.id, displayName: host.displayName }])
  })

  it('leaves out a User who changed from Going to Can\'t Go', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const changed = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(viewer.headers, event.id, 'Going')
    await rsvp(changed.headers, event.id, 'Going')
    await rsvp(changed.headers, event.id, 'Can\'t Go')

    expect(await myMutuals(viewer.headers)).toEqual([])
  })

  it('leaves out a Host who did not RSVP Going to their own Event', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(viewer.headers, event.id, 'Going')

    expect(await myMutuals(viewer.headers)).toEqual([])
    expect(await myMutuals(host.headers)).toEqual([])
  })

  it('needs a signed-in User', async () => {
    expect((await app.inject({ method: 'GET', url: '/me/mutuals' })).statusCode).toBe(401)
  })
})

/** Makes `a` and `b` Mutuals: both Going to an earlier Event of someone else. */
async function makeMutuals(a: { headers: AuthorizationHeaders }, b: { headers: AuthorizationHeaders }) {
  const earlier = await createPublishedEvent((await signUpUser()).headers)
  await rsvp(a.headers, earlier.id, 'Going')
  await rsvp(b.headers, earlier.id, 'Going')
}

const invitePicker = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/mutuals`, headers })

const inviteMutuals = (headers: AuthorizationHeaders, eventId: string, userIds: string[]) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/invites`, headers, payload: { userIds } })

const allowGuestsToInviteMutuals = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({
    method: 'PUT', url: `/events/${eventId}/rsvp-options`, headers,
    payload: { isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null, allowsGuestsToInviteMutuals: true },
  })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

const notificationsOf = async (headers: AuthorizationHeaders) =>
  notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json()).notifications

const CANNOT_INVITE_MUTUALS = { error: 'cannot_invite_mutuals', message: 'You can\'t invite Mutuals to this Event' }

describe('GET /events/:id/mutuals', () => {
  it('lists the Host\'s Mutuals who are not yet Guests of the Event', async () => {
    const host = await signUpUser()
    const amy = await signUpUser('amy')
    const zed = await signUpUser('zed')
    const alreadyGoing = await signUpUser()
    for (const mutual of [amy, zed, alreadyGoing]) await makeMutuals(host, mutual)
    const event = await createPublishedEvent(host.headers)
    await rsvp(alreadyGoing.headers, event.id, 'Going')

    const answer = await invitePicker(host.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(mutualsSchema.parse(answer.json()).mutuals).toEqual([
      { id: amy.user.id, displayName: amy.displayName },
      { id: zed.user.id, displayName: zed.displayName },
    ])
  })

  it('leaves out the Event\'s Host and Cohosts', async () => {
    const host = await signUpUser()
    const cohost = await signUpUser()
    const guest = await signUpUser()
    await makeMutuals(guest, host)
    await makeMutuals(guest, cohost)
    const event = await createPublishedEvent(host.headers)
    await rsvp(cohost.headers, event.id, 'Going')
    await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })
    await allowGuestsToInviteMutuals(host.headers, event.id)
    await rsvp(guest.headers, event.id, 'Going')

    expect(mutualsSchema.parse((await invitePicker(guest.headers, event.id)).json()).mutuals).toEqual([])
  })

  it('is for those who may invite Mutuals only', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await invitePicker(guest.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(CANNOT_INVITE_MUTUALS)
  })
})

describe('POST /events/:id/invites', () => {
  it('makes the Host\'s Mutuals Invited, so the Event shows in their Invites tab', async () => {
    const host = await signUpUser()
    const mutual = await signUpUser()
    await makeMutuals(host, mutual)
    const event = await createPublishedEvent(host.headers)

    const answer = await inviteMutuals(host.headers, event.id, [mutual.user.id])

    expect(answer.statusCode).toBe(200)
    expect(mutualsSchema.parse(answer.json()).mutuals).toEqual([])
    expect((await viewEventPage(mutual.headers, event.id)).viewerGuestStatus).toBe('Invited')
    const invites = homeEventsResponseSchema.parse((await app.inject({ method: 'GET', url: '/home/invites', headers: mutual.headers })).json())
    expect(invites.events.map(({ id }) => id)).toEqual([event.id])
  })

  it('notifies each invited Mutual', async () => {
    const host = await signUpUser()
    const mutual = await signUpUser()
    await makeMutuals(host, mutual)
    const event = await createPublishedEvent(host.headers)

    await inviteMutuals(host.headers, event.id, [mutual.user.id])

    expect(await notificationsOf(mutual.headers))
      .toMatchObject([{ kind: 'Guest invite', eventId: event.id, text: `${host.displayName} invited you to Rooftop drinks`, readAt: null }])
  })

  it('refuses a User who is not the inviter\'s Mutual, and invites nobody', async () => {
    const host = await signUpUser()
    const mutual = await signUpUser()
    const stranger = await signUpUser()
    await makeMutuals(host, mutual)
    const event = await createPublishedEvent(host.headers)

    const answer = await inviteMutuals(host.headers, event.id, [mutual.user.id, stranger.user.id])

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'not_a_mutual', message: 'You can only invite your Mutuals and Contact Matches' })
    expect((await viewEventPage(mutual.headers, event.id)).viewerGuestStatus).toBeNull()
    expect(await notificationsOf(stranger.headers)).toEqual([])
  })

  it('leaves a Mutual who is already a Guest in their Guest Status, without notifying them', async () => {
    const host = await signUpUser()
    const mutual = await signUpUser()
    await makeMutuals(host, mutual)
    const event = await createPublishedEvent(host.headers)
    await rsvp(mutual.headers, event.id, 'Maybe')

    expect((await inviteMutuals(host.headers, event.id, [mutual.user.id])).statusCode).toBe(200)

    expect((await viewEventPage(mutual.headers, event.id)).viewerGuestStatus).toBe('Maybe')
    expect(await notificationsOf(mutual.headers)).toEqual([])
  })

  it('lets a Cohost invite their Mutuals', async () => {
    const host = await signUpUser()
    const cohost = await signUpUser()
    const mutual = await signUpUser()
    await makeMutuals(cohost, mutual)
    const event = await createPublishedEvent(host.headers)
    await rsvp(cohost.headers, event.id, 'Going')
    await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })

    expect((await inviteMutuals(cohost.headers, event.id, [mutual.user.id])).statusCode).toBe(200)

    expect((await viewEventPage(mutual.headers, event.id)).viewerGuestStatus).toBe('Invited')
  })

  it('refuses a Guest while the Event does not allow Guests to invite Mutuals', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const mutual = await signUpUser()
    await makeMutuals(guest, mutual)
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await inviteMutuals(guest.headers, event.id, [mutual.user.id])

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(CANNOT_INVITE_MUTUALS)
    expect((await viewEventPage(guest.headers, event.id)).canViewerInviteMutuals).toBe(false)
    expect((await viewEventPage(mutual.headers, event.id)).viewerGuestStatus).toBeNull()
  })

  it('lets Going and Maybe Guests invite their Mutuals while the Event allows Guests to invite Mutuals', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await allowGuestsToInviteMutuals(host.headers, event.id)

    for (const guestStatus of ['Going', 'Maybe']) {
      const guest = await signUpUser()
      const mutual = await signUpUser()
      await makeMutuals(guest, mutual)
      await rsvp(guest.headers, event.id, guestStatus)

      expect((await viewEventPage(guest.headers, event.id)).canViewerInviteMutuals).toBe(true)
      expect((await inviteMutuals(guest.headers, event.id, [mutual.user.id])).statusCode).toBe(200)
      expect((await viewEventPage(mutual.headers, event.id)).viewerGuestStatus).toBe('Invited')
      expect(await notificationsOf(mutual.headers)).toMatchObject([{ kind: 'Guest invite', text: `${guest.displayName} invited you to Rooftop drinks` }])
    }
  })

  it('refuses other Guests and viewers even while the Event allows Guests to invite Mutuals', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await allowGuestsToInviteMutuals(host.headers, event.id)
    const cantGo = await signUpUser()
    await rsvp(cantGo.headers, event.id, 'Can\'t Go')
    const viewer = await signUpUser()

    for (const someone of [cantGo, viewer]) {
      const mutual = await signUpUser()
      await makeMutuals(someone, mutual)

      expect((await viewEventPage(someone.headers, event.id)).canViewerInviteMutuals).toBe(false)
      expect((await inviteMutuals(someone.headers, event.id, [mutual.user.id])).statusCode).toBe(403)
    }
  })

  it('shows the Host and Cohosts they may invite Mutuals', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await viewEventPage(host.headers, event.id)).canViewerInviteMutuals).toBe(true)
  })

  it('leaves the Event\'s Host and Cohosts as they are, without notifying them', async () => {
    const host = await signUpUser()
    const cohost = await signUpUser()
    const guest = await signUpUser()
    await makeMutuals(guest, host)
    await makeMutuals(guest, cohost)
    const event = await createPublishedEvent(host.headers)
    await rsvp(cohost.headers, event.id, 'Going')
    await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })
    await allowGuestsToInviteMutuals(host.headers, event.id)
    await rsvp(guest.headers, event.id, 'Going')

    expect((await inviteMutuals(guest.headers, event.id, [host.user.id, cohost.user.id])).statusCode).toBe(200)

    expect((await viewEventPage(host.headers, event.id)).viewerGuestStatus).toBeNull()
    expect((await viewEventPage(cohost.headers, event.id)).viewerGuestStatus).toBe('Going')
    for (const { headers } of [host, cohost]) {
      expect((await notificationsOf(headers)).filter(({ kind }) => kind === 'Guest invite')).toEqual([])
    }
  })

  it('refuses inviting to a Past Event', async () => {
    const host = await signUpUser()
    const mutual = await signUpUser()
    await makeMutuals(host, mutual)
    const past = await createPublishedEvent(host.headers, { startsAt: hoursFromNow(-3), endsAt: hoursFromNow(-1) })

    const answer = await inviteMutuals(host.headers, past.id, [mutual.user.id])

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'event_past', message: 'You can\'t invite Mutuals to a Past Event' })
    expect((await viewEventPage(mutual.headers, past.id)).viewerGuestStatus).toBeNull()
  })

  it('refuses inviting to a Draft', async () => {
    const host = await signUpUser()
    const mutual = await signUpUser()
    await makeMutuals(host, mutual)
    const draft = await createEvent(host.headers)

    const answer = await inviteMutuals(host.headers, draft.id, [mutual.user.id])

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'not_published', message: 'You can only invite Mutuals to a Published Event' })
  })

  it('rejects an empty list of Users, a signed-out request and an id that is not an Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await inviteMutuals(host.headers, event.id, [])).statusCode).toBe(400)
    expect((await app.inject({ method: 'POST', url: `/events/${event.id}/invites`, payload: { userIds: [host.user.id] } })).statusCode).toBe(401)
    expect((await inviteMutuals(host.headers, 'not-an-event', [host.user.id])).statusCode).toBe(404)
  })
})
