import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventSchema, homeEventsResponseSchema, sessionSchema, upcomingPublicEventsSchema, userProfileSchema } from '@partiful-clone/shared'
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

const follow = (headers: AuthorizationHeaders, userId: string) => app.inject({ method: 'PUT', url: `/users/${userId}/follow`, headers })

const unfollow = (headers: AuthorizationHeaders, userId: string) => app.inject({ method: 'DELETE', url: `/users/${userId}/follow`, headers })

const viewProfile = async (headers: AuthorizationHeaders, userId: string) => {
  const answer = await app.inject({ method: 'GET', url: `/users/${userId}`, headers })
  expect(answer.statusCode).toBe(200)
  return userProfileSchema.parse(answer.json())
}

describe('Follow', () => {
  it('follows another User, counting the follower on their profile and the followed User on the follower\'s', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()

    const answer = await follow(grace.headers, ada.user.id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ id: ada.user.id, followerCount: 1, followingCount: 0, viewerFollows: true })
    expect(await viewProfile(grace.headers, ada.user.id)).toMatchObject({ followerCount: 1, followingCount: 0, viewerFollows: true })
    expect(await viewProfile(ada.headers, grace.user.id)).toMatchObject({ followerCount: 0, followingCount: 1, viewerFollows: false })
  })

  it('counts a User who Follows twice once', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    await follow(grace.headers, ada.user.id)

    const answer = await follow(grace.headers, ada.user.id)

    expect(answer.json()).toMatchObject({ followerCount: 1, viewerFollows: true })
  })

  it('unfollows a User, taking the follower off their count', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()
    const linus = await signUpUser()
    await follow(grace.headers, ada.user.id)
    await follow(linus.headers, ada.user.id)

    const answer = await unfollow(grace.headers, ada.user.id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ followerCount: 1, viewerFollows: false })
    expect(await viewProfile(ada.headers, grace.user.id)).toMatchObject({ followingCount: 0 })
  })

  it('refuses to let a User Follow themselves', async () => {
    const ada = await signUpUser()

    const answer = await follow(ada.headers, ada.user.id)

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'cannot_follow_yourself', message: 'You can\'t Follow yourself' })
    expect(await viewProfile(ada.headers, ada.user.id)).toMatchObject({ followerCount: 0, followingCount: 0 })
  })

  it('answers 404 for a User that does not exist', async () => {
    const grace = await signUpUser()

    expect((await follow(grace.headers, randomUUID())).statusCode).toBe(404)
    expect((await unfollow(grace.headers, randomUUID())).statusCode).toBe(404)
  })

  it('rejects a request without an access token', async () => {
    const ada = await signUpUser()

    expect((await follow({}, ada.user.id)).statusCode).toBe(401)
    expect((await unfollow({}, ada.user.id)).statusCode).toBe(401)
  })
})

const hoursFromNow = (hours: number) => new Date(Date.now() + hours * 60 * 60 * 1000).toISOString()

const rooftop = { title: 'Rooftop drinks', timezone: 'America/New_York' }

async function createEvent(headers: AuthorizationHeaders, details: object) {
  const answer = await app.inject({ method: 'POST', url: '/events', headers, payload: { ...rooftop, startsAt: hoursFromNow(24), ...details } })
  expect(answer.statusCode).toBe(201)
  return eventSchema.parse(answer.json())
}

/** A Published Event with `visibility`. */
async function createPublishedEvent(headers: AuthorizationHeaders, visibility: 'Public' | 'Private', details: object = {}) {
  const event = await createEvent(headers, details)
  expect((await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })).statusCode).toBe(200)
  const privacy = { visibility, guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }
  expect((await app.inject({ method: 'PUT', url: `/events/${event.id}/display-and-privacy`, headers, payload: privacy })).statusCode).toBe(200)
  return event
}

const followingTab = async (headers: AuthorizationHeaders) => {
  const answer = await app.inject({ method: 'GET', url: '/home/following', headers })
  expect(answer.statusCode).toBe(200)
  return homeEventsResponseSchema.parse(answer.json()).events.map(({ title }) => title)
}

describe('GET /home/following', () => {
  it('lists the upcoming Public Events hosted by the Users the viewer Follows, soonest first', async () => {
    const viewer = await signUpUser()
    const ada = await signUpUser()
    const grace = await signUpUser()
    await follow(viewer.headers, ada.user.id)
    await follow(viewer.headers, grace.user.id)
    await createPublishedEvent(ada.headers, 'Public', { title: 'Later', startsAt: hoursFromNow(48) })
    await createPublishedEvent(grace.headers, 'Public', { title: 'Sooner', startsAt: hoursFromNow(24) })

    expect(await followingTab(viewer.headers)).toEqual(['Sooner', 'Later'])
  })

  it('leaves out the Events of Users the viewer does not Follow or unfollowed', async () => {
    const viewer = await signUpUser()
    const stranger = await signUpUser()
    const unfollowed = await signUpUser()
    await follow(viewer.headers, unfollowed.user.id)
    await unfollow(viewer.headers, unfollowed.user.id)
    await createPublishedEvent(stranger.headers, 'Public', { title: 'Stranger\'s' })
    await createPublishedEvent(unfollowed.headers, 'Public', { title: 'Unfollowed' })

    expect(await followingTab(viewer.headers)).toEqual([])
  })

  it('leaves out the followed User\'s Drafts, Past Events and Cancelled Events', async () => {
    const viewer = await signUpUser()
    const ada = await signUpUser()
    await follow(viewer.headers, ada.user.id)
    await createEvent(ada.headers, { title: 'Draft' })
    await createPublishedEvent(ada.headers, 'Public', { title: 'Past', startsAt: hoursFromNow(-30), endsAt: hoursFromNow(-28) })
    const cancelled = await createPublishedEvent(ada.headers, 'Public', { title: 'Cancelled' })
    expect((await app.inject({ method: 'POST', url: `/events/${cancelled.id}/cancel`, headers: ada.headers })).statusCode).toBe(200)

    expect(await followingTab(viewer.headers)).toEqual([])
  })

  it('rejects a signed-out request', async () => {
    expect((await app.inject({ method: 'GET', url: '/home/following' })).statusCode).toBe(401)
  })
})

const upcomingPublicEvents = async (headers: AuthorizationHeaders, userId: string) => {
  const answer = await app.inject({ method: 'GET', url: `/users/${userId}/events`, headers })
  expect(answer.statusCode).toBe(200)
  return upcomingPublicEventsSchema.parse(answer.json()).events.map(({ title }) => title)
}

describe('GET /users/:id/events', () => {
  it('lists the upcoming Public Events the User hosts, soonest first, whether or not the viewer Follows them', async () => {
    const viewer = await signUpUser()
    const ada = await signUpUser()
    await createPublishedEvent(ada.headers, 'Public', { title: 'Later', startsAt: hoursFromNow(48) })
    await createPublishedEvent(ada.headers, 'Public', { title: 'Sooner', startsAt: hoursFromNow(24) })
    await createEvent(ada.headers, { title: 'Draft' })
    await createPublishedEvent(ada.headers, 'Public', { title: 'Past', startsAt: hoursFromNow(-30), endsAt: hoursFromNow(-28) })

    expect(await upcomingPublicEvents(viewer.headers, ada.user.id)).toEqual(['Sooner', 'Later'])
  })

  it('answers 404 for a User that does not exist', async () => {
    const viewer = await signUpUser()

    expect((await app.inject({ method: 'GET', url: `/users/${randomUUID()}/events`, headers: viewer.headers })).statusCode).toBe(404)
  })

  it('rejects a signed-out request', async () => {
    const ada = await signUpUser()

    expect((await app.inject({ method: 'GET', url: `/users/${ada.user.id}/events` })).statusCode).toBe(401)
  })
})

describe('Private Events and Follow', () => {
  it('never lists a User\'s Private Event on their profile, to a Follower or to one of its Guests', async () => {
    const follower = await signUpUser()
    const guest = await signUpUser()
    const ada = await signUpUser()
    await follow(follower.headers, ada.user.id)
    const event = await createPublishedEvent(ada.headers, 'Private', { title: 'Private' })
    await app.inject({ method: 'POST', url: `/events/${event.id}/rsvp`, headers: guest.headers, payload: { guestStatus: 'Going' } })

    expect(await upcomingPublicEvents(follower.headers, ada.user.id)).toEqual([])
    expect(await upcomingPublicEvents(guest.headers, ada.user.id)).toEqual([])
  })

  it('never lists a followed User\'s Private Event on the Following tab, even to its Guests', async () => {
    const viewer = await signUpUser()
    const ada = await signUpUser()
    await follow(viewer.headers, ada.user.id)
    const event = await createPublishedEvent(ada.headers, 'Private', { title: 'Private' })
    await app.inject({ method: 'POST', url: `/events/${event.id}/rsvp`, headers: viewer.headers, payload: { guestStatus: 'Going' } })

    expect(await followingTab(viewer.headers)).toEqual([])
  })

  it('takes an Event off the Following tab once its Host makes it Private', async () => {
    const viewer = await signUpUser()
    const ada = await signUpUser()
    await follow(viewer.headers, ada.user.id)
    const event = await createPublishedEvent(ada.headers, 'Public', { title: 'Was Public' })
    const privacy = { visibility: 'Private', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false }
    await app.inject({ method: 'PUT', url: `/events/${event.id}/display-and-privacy`, headers: ada.headers, payload: privacy })

    expect(await followingTab(viewer.headers)).toEqual([])
  })
})
