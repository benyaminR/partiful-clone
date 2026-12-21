import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventSchema, homeEventsResponseSchema, notificationInboxSchema, optOutListSchema, sessionSchema } from '@partiful-clone/shared'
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

const optOut = (headers: AuthorizationHeaders, hostId: string) => app.inject({ method: 'PUT', url: `/users/${hostId}/opt-out`, headers })

const removeOptOut = (headers: AuthorizationHeaders, hostId: string) => app.inject({ method: 'DELETE', url: `/users/${hostId}/opt-out`, headers })

const optOutList = async (headers: AuthorizationHeaders) => {
  const answer = await app.inject({ method: 'GET', url: '/me/opt-outs', headers })
  expect(answer.statusCode).toBe(200)
  return optOutListSchema.parse(answer.json()).hosts
}

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()

/** A Published Event hosted by `headers`' User. */
async function createPublishedEvent(headers: AuthorizationHeaders) {
  const created = await app.inject({
    method: 'POST', url: '/events', headers, payload: { title: 'Rooftop drinks', timezone: 'America/New_York', startsAt: hoursFromNow(24) },
  })
  expect(created.statusCode).toBe(201)
  const event = eventSchema.parse(created.json())
  expect((await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })).statusCode).toBe(200)
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

/** Makes the Users Mutuals: all Going to one Event of a third User. */
async function makeMutuals(...guests: { headers: AuthorizationHeaders }[]) {
  const host = await signUpUser()
  const event = await createPublishedEvent(host.headers)
  for (const { headers } of guests) expect((await rsvp(headers, event.id, 'Going')).statusCode).toBe(200)
}

const invite = (headers: AuthorizationHeaders, eventId: string, userIds: string[]) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/invites`, headers, payload: { userIds } })

const invitesTab = async (headers: AuthorizationHeaders) => {
  const answer = await app.inject({ method: 'GET', url: '/home/invites', headers })
  expect(answer.statusCode).toBe(200)
  return homeEventsResponseSchema.parse(answer.json()).events.map(({ id }) => id)
}

const notificationCount = async (headers: AuthorizationHeaders) => {
  const answer = await app.inject({ method: 'GET', url: '/notifications', headers })
  return notificationInboxSchema.parse(answer.json()).notifications.length
}

describe('Opt-Out', () => {
  it('silently drops the Host\'s invites to a User who opted out of them, inviting the others', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const linus = await signUpUser()
    await makeMutuals(ada, grace, linus)
    const event = await createPublishedEvent(grace.headers)
    expect((await optOut(ada.headers, grace.user.id)).statusCode).toBe(204)
    const adaNotifications = await notificationCount(ada.headers)

    const answer = await invite(grace.headers, event.id, [ada.user.id, linus.user.id])

    expect(answer.statusCode).toBe(200)
    expect(await invitesTab(ada.headers)).toEqual([])
    expect(await notificationCount(ada.headers)).toBe(adaNotifications)
    expect(await invitesTab(linus.headers)).toEqual([event.id])
  })

  it('drops the invites a Cohost or Guest sends to the Host\'s Events too', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const linus = await signUpUser()
    await makeMutuals(ada, linus)
    const event = await createPublishedEvent(grace.headers)
    const rsvpOptions = { isMaybeEnabled: true, rsvpButtonStyle: 'Classic', rsvpDeadline: null, allowsGuestsToInviteMutuals: true }
    expect((await app.inject({ method: 'PUT', url: `/events/${event.id}/rsvp-options`, headers: grace.headers, payload: rsvpOptions })).statusCode).toBe(200)
    await rsvp(linus.headers, event.id, 'Going')
    await optOut(ada.headers, grace.user.id)

    expect((await invite(linus.headers, event.id, [ada.user.id])).statusCode).toBe(200)

    expect(await invitesTab(ada.headers)).toEqual([])
  })

  it('takes invites from the Host again once the User removes them from their Opt-Out List', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    await makeMutuals(ada, grace)
    const event = await createPublishedEvent(grace.headers)
    await optOut(ada.headers, grace.user.id)

    expect((await removeOptOut(ada.headers, grace.user.id)).statusCode).toBe(204)
    await invite(grace.headers, event.id, [ada.user.id])

    expect(await invitesTab(ada.headers)).toEqual([event.id])
  })

  it('keeps taking invites from Hosts the User did not opt out of', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const linus = await signUpUser()
    await makeMutuals(ada, grace, linus)
    const event = await createPublishedEvent(linus.headers)
    await optOut(ada.headers, grace.user.id)

    await invite(linus.headers, event.id, [ada.user.id])

    expect(await invitesTab(ada.headers)).toEqual([event.id])
  })

  it('lists the Hosts the User opted out of on their Opt-Out List, and not those they removed', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const linus = await signUpUser()
    await optOut(ada.headers, grace.user.id)
    await optOut(ada.headers, grace.user.id)
    await optOut(ada.headers, linus.user.id)
    await removeOptOut(ada.headers, linus.user.id)

    expect(await optOutList(ada.headers)).toEqual([{ id: grace.user.id, displayName: expect.any(String) }])
    expect(await optOutList(grace.headers)).toEqual([])
  })

  it('refuses to let a User Opt-Out of their own invites', async () => {
    const ada = await signUpUser()

    const answer = await optOut(ada.headers, ada.user.id)

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'cannot_opt_out_of_yourself', message: 'You can\'t Opt-Out of your own invites' })
    expect(await optOutList(ada.headers)).toEqual([])
  })

  it('answers 404 for a Host that does not exist', async () => {
    const ada = await signUpUser()

    expect((await optOut(ada.headers, randomUUID())).statusCode).toBe(404)
    expect((await removeOptOut(ada.headers, randomUUID())).statusCode).toBe(404)
  })

  it('rejects a signed-out request', async () => {
    const ada = await signUpUser()

    expect((await optOut({}, ada.user.id)).statusCode).toBe(401)
    expect((await removeOptOut({}, ada.user.id)).statusCode).toBe(401)
    expect((await app.inject({ method: 'GET', url: '/me/opt-outs' })).statusCode).toBe(401)
  })
})
