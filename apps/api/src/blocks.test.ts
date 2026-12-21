import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import {
  activityFeedSchema, blastSchema, blockListSchema, eventSchema, homeEventsResponseSchema, invitePickerSchema, notificationInboxSchema, sessionSchema,
} from '@partiful-clone/shared'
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

const block = (headers: AuthorizationHeaders, userId: string) => app.inject({ method: 'PUT', url: `/users/${userId}/block`, headers })

const unblock = (headers: AuthorizationHeaders, userId: string) => app.inject({ method: 'DELETE', url: `/users/${userId}/block`, headers })

const blockList = async (headers: AuthorizationHeaders) => {
  const answer = await app.inject({ method: 'GET', url: '/me/blocks', headers })
  expect(answer.statusCode).toBe(200)
  return blockListSchema.parse(answer.json()).blockedUsers
}

const viewProfile = (headers: AuthorizationHeaders, userId: string) => app.inject({ method: 'GET', url: `/users/${userId}`, headers })

describe('Block', () => {
  it('hides the blocker\'s profile from the blocked User', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()

    expect((await block(ada.headers, grace.user.id)).statusCode).toBe(204)

    const answer = await viewProfile(grace.headers, ada.user.id)
    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'user_not_found', message: 'This User does not exist' })
  })

  it('still shows the blocked User\'s profile to the blocker, marked as Blocked', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    await block(ada.headers, grace.user.id)

    const answer = await viewProfile(ada.headers, grace.user.id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ id: grace.user.id, viewerBlocks: true })
    expect((await viewProfile(grace.headers, grace.user.id)).json()).toMatchObject({ viewerBlocks: false })
  })

  it('lets a blocked User Block the blocker back', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    await block(ada.headers, grace.user.id)

    expect((await block(grace.headers, ada.user.id)).statusCode).toBe(204)
    expect((await viewProfile(ada.headers, grace.user.id)).statusCode).toBe(404)
  })

  it('unblocks a User, showing them the blocker\'s profile again', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    await block(ada.headers, grace.user.id)

    expect((await unblock(ada.headers, grace.user.id)).statusCode).toBe(204)

    expect((await viewProfile(grace.headers, ada.user.id)).statusCode).toBe(200)
    expect((await viewProfile(ada.headers, grace.user.id)).json()).toMatchObject({ viewerBlocks: false })
  })

  it('lists the Users the viewer Blocks on their Block List, by display name, and not those they unblocked', async () => {
    const ada = await signUpUser()
    const zed = await signUpUser()
    const grace = await signUpUser()
    const linus = await signUpUser()
    await block(ada.headers, grace.user.id)
    await block(ada.headers, grace.user.id)
    await block(ada.headers, linus.user.id)
    await block(ada.headers, zed.user.id)
    await unblock(ada.headers, linus.user.id)

    const listed = await blockList(ada.headers)

    expect(listed.map(({ id }) => id).sort()).toEqual([grace.user.id, zed.user.id].sort())
    expect(listed.map(({ displayName }) => displayName)).toEqual([...listed.map(({ displayName }) => displayName)].sort())
    expect(await blockList(grace.headers)).toEqual([])
  })

  it('refuses to let a User Block themselves', async () => {
    const ada = await signUpUser()

    const answer = await block(ada.headers, ada.user.id)

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'cannot_block_yourself', message: 'You can\'t Block yourself' })
    expect(await blockList(ada.headers)).toEqual([])
  })

  it('hides the blocker\'s upcoming Public Events and Follow button from the blocked User', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    await block(ada.headers, grace.user.id)

    expect((await app.inject({ method: 'GET', url: `/users/${ada.user.id}/events`, headers: grace.headers })).statusCode).toBe(404)
    expect((await app.inject({ method: 'PUT', url: `/users/${ada.user.id}/follow`, headers: grace.headers })).statusCode).toBe(404)
  })

  it('answers 404 for a User that does not exist', async () => {
    const ada = await signUpUser()

    expect((await block(ada.headers, randomUUID())).statusCode).toBe(404)
    expect((await unblock(ada.headers, randomUUID())).statusCode).toBe(404)
  })

  it('rejects a signed-out request', async () => {
    const ada = await signUpUser()

    expect((await block({}, ada.user.id)).statusCode).toBe(401)
    expect((await unblock({}, ada.user.id)).statusCode).toBe(401)
    expect((await app.inject({ method: 'GET', url: '/me/blocks' })).statusCode).toBe(401)
  })
})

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

const comment = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/comments`, headers, payload: { text: 'See you there!' } })

describe('Block and comments', () => {
  it('keeps a blocked Going Guest from commenting on the blocker\'s Event', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const event = await createPublishedEvent(ada.headers)
    expect((await rsvp(grace.headers, event.id, 'Going')).statusCode).toBe(200)
    await block(ada.headers, grace.user.id)

    const answer = await comment(grace.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toMatchObject({ error: 'cannot_comment' })
    const feed = await app.inject({ method: 'GET', url: `/events/${event.id}/activity-feed`, headers: grace.headers })
    expect(activityFeedSchema.parse(feed.json()).viewerCanComment).toBe(false)
  })

  it('lets the Guest comment again once the Host unblocks them', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const event = await createPublishedEvent(ada.headers)
    await rsvp(grace.headers, event.id, 'Going')
    await block(ada.headers, grace.user.id)
    await unblock(ada.headers, grace.user.id)

    expect((await comment(grace.headers, event.id)).statusCode).toBe(201)
  })

  it('still lets the Host comment on their own Event after Blocking a Guest, and other Guests too', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const linus = await signUpUser()
    const event = await createPublishedEvent(ada.headers)
    await rsvp(grace.headers, event.id, 'Going')
    await rsvp(linus.headers, event.id, 'Maybe')
    await block(ada.headers, grace.user.id)

    expect((await comment(ada.headers, event.id)).statusCode).toBe(201)
    expect((await comment(linus.headers, event.id)).statusCode).toBe(201)
  })

  it('keeps a blocked Cohost from commenting on the blocker\'s Event', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const event = await createPublishedEvent(ada.headers)
    await rsvp(grace.headers, event.id, 'Going')
    const promoted = await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: ada.headers, payload: { userId: grace.user.id } })
    expect(promoted.statusCode).toBe(200)
    await block(ada.headers, grace.user.id)

    const answer = await comment(grace.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toMatchObject({ error: 'cannot_comment' })
  })

  it('keeps a blocked Guest from replying to a Blast on the blocker\'s Event', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const event = await createPublishedEvent(ada.headers)
    await rsvp(grace.headers, event.id, 'Going')
    const sent = await app.inject({ method: 'POST', url: `/events/${event.id}/blasts`, headers: ada.headers, payload: { text: 'Doors at 7', recipients: ['Going'] } })
    const blast = blastSchema.parse(sent.json())
    await block(ada.headers, grace.user.id)

    const answer = await app.inject({ method: 'POST', url: `/events/${event.id}/blasts/${blast.id}/replies`, headers: grace.headers, payload: { text: 'Yes!' } })

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toMatchObject({ error: 'cannot_reply' })
    const feed = activityFeedSchema.parse((await app.inject({ method: 'GET', url: `/events/${event.id}/activity-feed`, headers: ada.headers })).json())
    expect(feed.blasts[0]?.replies).toEqual([])
  })
})

/** Makes the Users Mutuals: all Going to one Event of a third User. */
async function makeMutuals(...guests: { headers: AuthorizationHeaders }[]) {
  const host = await signUpUser()
  const event = await createPublishedEvent(host.headers)
  for (const { headers } of guests) expect((await rsvp(headers, event.id, 'Going')).statusCode).toBe(200)
}

const invitePicker = async (headers: AuthorizationHeaders, eventId: string) => {
  const answer = await app.inject({ method: 'GET', url: `/events/${eventId}/mutuals`, headers })
  expect(answer.statusCode).toBe(200)
  return invitePickerSchema.parse(answer.json()).mutuals.map(({ id }) => id)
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

describe('Block and invites', () => {
  it('leaves the blocker out of the blocked User\'s Invite Picker', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const linus = await signUpUser()
    await makeMutuals(ada, grace, linus)
    const event = await createPublishedEvent(grace.headers)
    await block(ada.headers, grace.user.id)

    expect(await invitePicker(grace.headers, event.id)).toEqual([linus.user.id])
  })

  it('drops the blocked User\'s invite to the blocker, inviting the others', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const linus = await signUpUser()
    await makeMutuals(ada, grace, linus)
    const event = await createPublishedEvent(grace.headers)
    await block(ada.headers, grace.user.id)
    const adaNotifications = await notificationCount(ada.headers)

    expect((await invite(grace.headers, event.id, [ada.user.id, linus.user.id])).statusCode).toBe(200)

    expect(await invitesTab(ada.headers)).toEqual([])
    expect(await notificationCount(ada.headers)).toBe(adaNotifications)
    expect(await invitesTab(linus.headers)).toEqual([event.id])
  })
})
