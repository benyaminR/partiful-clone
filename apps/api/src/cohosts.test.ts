import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventSchema, manageHostsSchema, notificationInboxSchema, sessionSchema } from '@partiful-clone/shared'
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
  const email = `user-${randomUUID()}@example.com`
  const answer = await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: 'correct-horse', acceptedTerms: true } })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, displayName: email.slice(0, email.indexOf('@')), headers: { authorization: `Bearer ${session.accessToken}` } }
}

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

async function createEvent(headers: AuthorizationHeaders) {
  return eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: rooftop })).json())
}

async function createPublishedEvent(headers: AuthorizationHeaders) {
  const event = await createEvent(headers)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const manageHosts = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/hosts`, headers })

const addCohost = (headers: AuthorizationHeaders, eventId: string, userId: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/cohosts`, headers, payload: { userId } })

const removeCohost = (headers: AuthorizationHeaders, eventId: string, userId: string) =>
  app.inject({ method: 'DELETE', url: `/events/${eventId}/cohosts/${userId}`, headers })

const setCohostLink = (headers: AuthorizationHeaders, eventId: string, isEnabled: boolean) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/cohost-link`, headers, payload: { isEnabled } })

describe('GET /events/:id/hosts', () => {
  it('offers the Guests who are neither Host nor Cohost, earliest Guest first', async () => {
    const { host, cohost, guest, event } = await createEventWithCohost()
    const later = await signUpUser()
    await rsvp(later.headers, event.id, 'Can\'t Go')
    await rsvp(host.headers, event.id, 'Going')

    const { guests } = manageHostsSchema.parse((await manageHosts(cohost.headers, event.id)).json())

    expect(guests).toEqual([{ id: guest.user.id, displayName: guest.displayName }, { id: later.user.id, displayName: later.displayName }])
  })
})

describe('POST /events/:id/cohosts', () => {
  it('makes a Guest a Cohost, listed under the Host in Manage Hosts', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await addCohost(host.headers, event.id, guest.user.id)

    expect(answer.statusCode).toBe(200)
    const expected = {
      host: { id: host.user.id, displayName: host.displayName },
      cohosts: [{ id: guest.user.id, displayName: guest.displayName }],
      guests: [],
      cohostLink: null,
    }
    expect(manageHostsSchema.parse(answer.json())).toEqual(expected)
    expect((await manageHosts(host.headers, event.id)).json()).toEqual(expected)
  })

  it('refuses a User who is not a Guest of the Event', async () => {
    const host = await signUpUser()
    const stranger = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await addCohost(host.headers, event.id, stranger.user.id)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'not_a_guest', message: 'Only a Guest of the Event can become a Cohost' })
    expect(manageHostsSchema.parse((await manageHosts(host.headers, event.id)).json()).cohosts).toEqual([])
  })

  it('refuses to make the Host a Cohost', async () => {
    const host = await signUpUser()
    const cohost = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(host.headers, event.id, 'Going')
    await rsvp(cohost.headers, event.id, 'Going')
    await addCohost(host.headers, event.id, cohost.user.id)

    const answer = await addCohost(cohost.headers, event.id, host.user.id)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'already_the_host', message: 'The Host already has every host power' })
  })

  it('notifies the new Cohost', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    await addCohost(host.headers, event.id, guest.user.id)

    expect(notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers: guest.headers })).json()).notifications)
      .toMatchObject([{ kind: 'Cohost invite', eventId: event.id, text: `${host.displayName} made you a Cohost of Rooftop drinks`, readAt: null }])
  })
})

/** A Published Event with its Host, a Cohost, and a Going Guest who holds no host role. */
async function createEventWithCohost() {
  const host = await signUpUser()
  const cohost = await signUpUser()
  const guest = await signUpUser()
  const event = await createPublishedEvent(host.headers)
  await rsvp(cohost.headers, event.id, 'Going')
  await rsvp(guest.headers, event.id, 'Going')
  await addCohost(host.headers, event.id, cohost.user.id)
  return { host, cohost, guest, event }
}

const viewEvent = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}`, headers })

const NOT_A_HOST = { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' }

describe('Permissions (SPEC 2.3)', () => {
  it('tells a Cohost they are a Cohost', async () => {
    const { cohost, guest, event } = await createEventWithCohost()

    expect(eventSchema.parse((await viewEvent(cohost.headers, event.id)).json()).viewerRole).toBe('Cohost')
    expect(eventSchema.parse((await viewEvent(guest.headers, event.id)).json()).viewerRole).toBeNull()
  })

  it('lets a Cohost edit the Event', async () => {
    const { cohost, event } = await createEventWithCohost()

    const answer = await app.inject({ method: 'PUT', url: `/events/${event.id}`, headers: cohost.headers, payload: { ...rooftop, title: 'Rooftop drinks, moved' } })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ title: 'Rooftop drinks, moved', viewerRole: 'Cohost' })
  })

  it('lets a Cohost change the Event\'s settings', async () => {
    const { cohost, event } = await createEventWithCohost()

    const answer = await app.inject({
      method: 'PUT', url: `/events/${event.id}/rsvp-options`, headers: cohost.headers,
      payload: { isMaybeEnabled: false, rsvpButtonStyle: 'Hearts', rsvpDeadline: null },
    })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ rsvpOptions: { isMaybeEnabled: false, rsvpButtonStyle: 'Hearts' } })
  })

  it('lets a Cohost set the Event\'s Cover', async () => {
    const { cohost, event } = await createEventWithCohost()

    const answer = await app.inject({ method: 'PUT', url: `/events/${event.id}/cover`, headers: cohost.headers, payload: { posterId: 'birthday-balloons' } })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ cover: { kind: 'Poster', posterId: 'birthday-balloons' } })
  })

  it('lets a Cohost cancel the Event', async () => {
    const { cohost, event } = await createEventWithCohost()

    const answer = await app.inject({ method: 'POST', url: `/events/${event.id}/cancel`, headers: cohost.headers })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ status: 'Cancelled' })
  })

  it('lets a Cohost publish a Draft', async () => {
    const host = await signUpUser()
    const cohost = await signUpUser()
    const draft = await createEvent(host.headers)
    await openCohostLink(cohost.headers, await enableCohostLink(host.headers, draft.id))

    const answer = await app.inject({ method: 'POST', url: `/events/${draft.id}/publish`, headers: cohost.headers })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ status: 'Published' })
  })

  it('lists the Event in a Cohost\'s Hosting and Next Up', async () => {
    const { cohost, event } = await createEventWithCohost()
    await rsvp(cohost.headers, event.id, 'Can\'t Go')

    for (const tab of ['hosting', 'next-up']) {
      const answer = await app.inject({ method: 'GET', url: `/home/${tab}`, headers: cohost.headers })
      expect(answer.json()).toEqual({ events: [expect.objectContaining({ id: event.id, viewerRole: 'Cohost' })] })
    }
  })

  it('lets a Cohost add another Cohost', async () => {
    const { cohost, guest, event } = await createEventWithCohost()

    const answer = await addCohost(cohost.headers, event.id, guest.user.id)

    expect(answer.statusCode).toBe(200)
    expect(manageHostsSchema.parse(answer.json()).cohosts.map(({ id }) => id)).toEqual([cohost.user.id, guest.user.id])
  })

  it('forbids a Cohost from deleting the Event', async () => {
    const { cohost, host, event } = await createEventWithCohost()

    const answer = await app.inject({ method: 'DELETE', url: `/events/${event.id}`, headers: cohost.headers })

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_the_host', message: 'Only the Event\'s Host can delete it' })
    expect((await viewEvent(host.headers, event.id)).statusCode).toBe(200)
  })

  it('lets the Host delete the Event, its Cohosts with it', async () => {
    const { host, cohost, event } = await createEventWithCohost()

    expect((await app.inject({ method: 'DELETE', url: `/events/${event.id}`, headers: host.headers })).statusCode).toBe(204)
    expect((await viewEvent(cohost.headers, event.id)).statusCode).toBe(404)
  })

  it('gives a Going Guest none of the host powers', async () => {
    const { guest, cohost, event } = await createEventWithCohost()

    const answers = [
      await app.inject({ method: 'PUT', url: `/events/${event.id}`, headers: guest.headers, payload: rooftop }),
      await app.inject({ method: 'PUT', url: `/events/${event.id}/rsvp-options`, headers: guest.headers, payload: { isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null } }),
      await app.inject({ method: 'POST', url: `/events/${event.id}/cancel`, headers: guest.headers }),
      await manageHosts(guest.headers, event.id),
      await addCohost(guest.headers, event.id, guest.user.id),
      await removeCohost(guest.headers, event.id, cohost.user.id),
      await setCohostLink(guest.headers, event.id, true),
    ]

    for (const answer of answers) {
      expect(answer.statusCode).toBe(403)
      expect(answer.json()).toEqual(NOT_A_HOST)
    }
    const deleted = await app.inject({ method: 'DELETE', url: `/events/${event.id}`, headers: guest.headers })
    expect(deleted.statusCode).toBe(403)
    const cover = await app.inject({ method: 'PUT', url: `/events/${event.id}/cover`, headers: guest.headers, payload: { posterId: 'birthday-balloons' } })
    expect(cover.statusCode).toBe(404)
  })

  it('gives a User who is not a Guest none of the host powers', async () => {
    const { cohost, event } = await createEventWithCohost()
    const viewer = await signUpUser()

    const answers = [
      await app.inject({ method: 'PUT', url: `/events/${event.id}`, headers: viewer.headers, payload: rooftop }),
      await app.inject({ method: 'POST', url: `/events/${event.id}/cancel`, headers: viewer.headers }),
      await manageHosts(viewer.headers, event.id),
      await addCohost(viewer.headers, event.id, viewer.user.id),
      await removeCohost(viewer.headers, event.id, cohost.user.id),
      await setCohostLink(viewer.headers, event.id, true),
    ]

    for (const answer of answers) {
      expect(answer.statusCode).toBe(403)
      expect(answer.json()).toEqual(NOT_A_HOST)
    }
    expect((await app.inject({ method: 'DELETE', url: `/events/${event.id}`, headers: viewer.headers })).statusCode).toBe(403)
    expect((await app.inject({ method: 'PUT', url: `/events/${event.id}/cover`, headers: viewer.headers, payload: { posterId: 'birthday-balloons' } })).statusCode).toBe(404)
  })

  it('shows a Draft to its Cohost but to no Guest or other User', async () => {
    const host = await signUpUser()
    const cohost = await signUpUser()
    const viewer = await signUpUser()
    const draft = await createEvent(host.headers)
    await openCohostLink(cohost.headers, await enableCohostLink(host.headers, draft.id))

    expect((await viewEvent(cohost.headers, draft.id)).json()).toMatchObject({ status: 'Draft', viewerRole: 'Cohost' })
    expect((await viewEvent(viewer.headers, draft.id)).statusCode).toBe(404)
    expect((await app.inject({ method: 'POST', url: `/events/${draft.id}/publish`, headers: viewer.headers })).statusCode).toBe(404)
  })
})

const CANNOT_REMOVE_HOST = { error: 'cannot_remove_host', message: 'Nobody can remove the Event\'s Host' }

describe('DELETE /events/:id/cohosts/:userId', () => {
  it('lets the Host remove a Cohost, who loses their host powers', async () => {
    const { host, cohost, event } = await createEventWithCohost()

    const answer = await removeCohost(host.headers, event.id, cohost.user.id)

    expect(answer.statusCode).toBe(200)
    expect(manageHostsSchema.parse(answer.json()).cohosts).toEqual([])
    expect(eventSchema.parse((await viewEvent(cohost.headers, event.id)).json()).viewerRole).toBeNull()
    expect((await manageHosts(cohost.headers, event.id)).statusCode).toBe(403)
  })

  it('keeps the removed Cohost a Guest in their Guest Status', async () => {
    const { host, cohost, event } = await createEventWithCohost()

    await removeCohost(host.headers, event.id, cohost.user.id)

    expect((await viewEvent(cohost.headers, event.id)).json()).toMatchObject({ viewerGuestStatus: 'Going' })
  })

  it('lets a Cohost remove another Cohost', async () => {
    const { host, cohost, guest, event } = await createEventWithCohost()
    await addCohost(host.headers, event.id, guest.user.id)

    const answer = await removeCohost(cohost.headers, event.id, guest.user.id)

    expect(answer.statusCode).toBe(200)
    expect(manageHostsSchema.parse(answer.json()).cohosts.map(({ id }) => id)).toEqual([cohost.user.id])
  })

  it('forbids the Host from removing the Host', async () => {
    const { host, event } = await createEventWithCohost()

    const answer = await removeCohost(host.headers, event.id, host.user.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(CANNOT_REMOVE_HOST)
  })

  it('forbids a Cohost from removing the Host', async () => {
    const { host, cohost, event } = await createEventWithCohost()

    const answer = await removeCohost(cohost.headers, event.id, host.user.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(CANNOT_REMOVE_HOST)
    expect(manageHostsSchema.parse((await manageHosts(host.headers, event.id)).json()).host.id).toBe(host.user.id)
  })

  it('answers 404 for a User who is not a Cohost', async () => {
    const { host, guest, event } = await createEventWithCohost()

    const answer = await removeCohost(host.headers, event.id, guest.user.id)

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'not_a_cohost', message: 'This User is not a Cohost of the Event' })
  })
})

const openCohostLink = (headers: AuthorizationHeaders, link: string) =>
  app.inject({ method: 'POST', url: `/cohost-links/${link.slice(link.lastIndexOf('/') + 1)}/open`, headers })

async function enableCohostLink(headers: AuthorizationHeaders, eventId: string): Promise<string> {
  const { cohostLink } = manageHostsSchema.parse((await setCohostLink(headers, eventId, true)).json())
  return cohostLink!
}

const COHOST_LINK_NOT_FOUND = { error: 'cohost_link_not_found', message: 'This Cohost Link no longer works' }

describe('PUT /events/:id/cohost-link', () => {
  it('turns Add Cohost Via Link on, giving the Event a Cohost Link', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await setCohostLink(host.headers, event.id, true)

    expect(answer.statusCode).toBe(200)
    const { cohostLink } = manageHostsSchema.parse(answer.json())
    expect(cohostLink).toMatch(/^partiful-clone:\/\/cohost\/[A-Za-z0-9_-]{16,}$/)
    expect(manageHostsSchema.parse((await manageHosts(host.headers, event.id)).json()).cohostLink).toBe(cohostLink)
  })

  it('keeps the same Cohost Link while it stays on', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const first = await enableCohostLink(host.headers, event.id)

    expect(await enableCohostLink(host.headers, event.id)).toBe(first)
  })

  it('turns it off, so the Cohost Link no longer grants Cohost', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const link = await enableCohostLink(host.headers, event.id)

    const answer = await setCohostLink(host.headers, event.id, false)

    expect(manageHostsSchema.parse(answer.json()).cohostLink).toBeNull()
    const opened = await openCohostLink(other.headers, link)
    expect(opened.statusCode).toBe(404)
    expect(opened.json()).toEqual(COHOST_LINK_NOT_FOUND)
  })

  it('gives a new Cohost Link when turned on again, and the old one stops working', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const old = await enableCohostLink(host.headers, event.id)
    await setCohostLink(host.headers, event.id, false)

    const renewed = await enableCohostLink(host.headers, event.id)

    expect(renewed).not.toBe(old)
    expect((await openCohostLink(other.headers, old)).statusCode).toBe(404)
  })

  it('lets a Cohost turn it on', async () => {
    const { cohost, event } = await createEventWithCohost()

    const answer = await setCohostLink(cohost.headers, event.id, true)

    expect(answer.statusCode).toBe(200)
    expect(manageHostsSchema.parse(answer.json()).cohostLink).not.toBeNull()
  })
})

describe('POST /cohost-links/:token/open', () => {
  it('makes the signed-in User a Cohost of the Event', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const link = await enableCohostLink(host.headers, event.id)

    const answer = await openCohostLink(other.headers, link)

    expect(answer.statusCode).toBe(200)
    expect(eventSchema.parse(answer.json())).toMatchObject({ id: event.id, viewerRole: 'Cohost' })
    expect(manageHostsSchema.parse((await manageHosts(host.headers, event.id)).json()).cohosts)
      .toEqual([{ id: other.user.id, displayName: other.displayName }])
  })

  it('grants Cohost on a Draft, which the new Cohost then sees', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const draft = await createEvent(host.headers)
    const link = await enableCohostLink(host.headers, draft.id)

    expect((await openCohostLink(other.headers, link)).statusCode).toBe(200)

    expect((await viewEvent(other.headers, draft.id)).json()).toMatchObject({ status: 'Draft', viewerRole: 'Cohost' })
    const hosting = await app.inject({ method: 'GET', url: '/home/hosting', headers: other.headers })
    expect(hosting.json()).toEqual({ events: [expect.objectContaining({ id: draft.id, viewerRole: 'Cohost' })] })
  })

  it('adds the User once however often they open it', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const link = await enableCohostLink(host.headers, event.id)

    await openCohostLink(other.headers, link)
    const again = await openCohostLink(other.headers, link)

    expect(again.statusCode).toBe(200)
    expect(manageHostsSchema.parse((await manageHosts(host.headers, event.id)).json()).cohosts).toHaveLength(1)
  })

  it('leaves the Host the Host when they open it', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const link = await enableCohostLink(host.headers, event.id)

    const answer = await openCohostLink(host.headers, link)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ viewerRole: 'Host' })
    expect(manageHostsSchema.parse((await manageHosts(host.headers, event.id)).json()).cohosts).toEqual([])
  })

  it('answers 404 for a token that is no Cohost Link', async () => {
    const user = await signUpUser()

    const answer = await openCohostLink(user.headers, 'partiful-clone://cohost/not-a-token')

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual(COHOST_LINK_NOT_FOUND)
  })

  it('rejects a signed-out request', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const link = await enableCohostLink(host.headers, event.id)

    expect((await openCohostLink({}, link)).statusCode).toBe(401)
  })
})
