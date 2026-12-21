import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { commentSchema, eventSchema, mentionableUsersSchema, notificationInboxSchema, sessionSchema, type GuestStatus } from '@partiful-clone/shared'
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

async function createPublishedEvent(headers: AuthorizationHeaders, guestListDisplay = 'All Guests') {
  const payload = { title: 'Rooftop drinks', startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), timezone: 'America/New_York' }
  const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload })).json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  const displayAndPrivacy = { visibility: 'Private', guestListDisplay, isAddressHiddenUntilGoing: false }
  expect((await app.inject({ method: 'PUT', url: `/events/${event.id}/display-and-privacy`, headers, payload: displayAndPrivacy })).statusCode).toBe(200)
  return event
}

async function signUpGuest(eventId: string, guestStatus: GuestStatus) {
  const guest = await signUpUser()
  await app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers: guest.headers, payload: { guestStatus } })
  return guest
}

async function addCohost(host: AuthorizationHeaders, eventId: string) {
  const cohost = await signUpGuest(eventId, 'Can\'t Go')
  await app.inject({ method: 'POST', url: `/events/${eventId}/cohosts`, headers: host, payload: { userId: cohost.user.id } })
  return cohost
}

const viewMentionableUsers = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/mentionable-users`, headers })

const postComment = (headers: AuthorizationHeaders, eventId: string, payload: object) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/comments`, headers, payload })

async function readInbox(headers: AuthorizationHeaders) {
  return notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json()).notifications
}

const asMentionable = ({ user, displayName }: { user: { id: string }, displayName: string }) => ({ id: user.id, displayName })

describe('GET /events/:id/mentionable-users', () => {
  it('offers the Host, the Cohosts and the Guests the Guest List shows the author, but not the author', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const cohost = await addCohost(host.headers, event.id)
    const going = await signUpGuest(event.id, 'Going')
    const maybe = await signUpGuest(event.id, 'Maybe')

    const answer = await viewMentionableUsers(going.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(mentionableUsersSchema.parse(answer.json())).toEqual({ users: [asMentionable(host), asMentionable(cohost), asMentionable(maybe)] })
  })

  it('offers a Guest only the Guests the Guest List Display lets them see', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Going only')
    const going = await signUpGuest(event.id, 'Going')
    const maybe = await signUpGuest(event.id, 'Maybe')

    const offered = mentionableUsersSchema.parse((await viewMentionableUsers(maybe.headers, event.id)).json())

    expect(offered.users).toEqual([asMentionable(host), asMentionable(going)])
  })

  it('does not offer anyone to a User who can\'t comment', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const cantGo = await signUpGuest(event.id, 'Can\'t Go')

    const answer = await viewMentionableUsers(cantGo.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'cannot_comment', message: 'Only Hosts and Going or Maybe Guests can comment' })
  })
})

describe('Mentions in Comments', () => {
  it('shows the mentioned Users on the Comment and notifies each of them', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await signUpGuest(event.id, 'Going')
    const maybe = await signUpGuest(event.id, 'Maybe')

    const answer = await postComment(going.headers, event.id, {
      text: `@${host.displayName} @${maybe.displayName} who brings ice?`, mentionedUserIds: [host.user.id, maybe.user.id, host.user.id],
    })

    expect(answer.statusCode).toBe(201)
    expect(commentSchema.parse(answer.json()).mentions).toEqual([asMentionable(host), asMentionable(maybe)])
    for (const mentioned of [host, maybe]) {
      expect(await readInbox(mentioned.headers)).toMatchObject([
        { kind: 'Mention', eventId: event.id, text: `${going.displayName} mentioned you in a Comment on Rooftop drinks` },
      ])
    }
    expect(await readInbox(going.headers)).toEqual([])
  })

  it('keeps a Comment\'s Mentions on the Activity Feed', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await signUpGuest(event.id, 'Going')
    const comment = commentSchema.parse((await postComment(host.headers, event.id, { text: `@${going.displayName} hi`, mentionedUserIds: [going.user.id] })).json())

    const feed = (await app.inject({ method: 'GET', url: `/events/${event.id}/activity-feed`, headers: going.headers })).json<{ comments: unknown[] }>()

    expect(feed.comments).toEqual([{ ...comment, replies: [] }])
  })

  it('gives the author of the Comment replied to only the reply Notification when the reply also mentions them', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await signUpGuest(event.id, 'Going')
    const comment = commentSchema.parse((await postComment(going.headers, event.id, { text: 'Bring snacks?' })).json())

    await postComment(host.headers, event.id, { text: `@${going.displayName} yes!`, parentId: comment.id, mentionedUserIds: [going.user.id] })

    expect(await readInbox(going.headers)).toMatchObject([{ kind: 'Comment reply' }])
  })

  it('refuses a Mention of a User the author can\'t mention', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, 'Hosts only')
    const going = await signUpGuest(event.id, 'Going')
    const maybe = await signUpGuest(event.id, 'Maybe')
    const stranger = await signUpUser()

    for (const mentioned of [maybe, stranger, going]) {
      const answer = await postComment(going.headers, event.id, { text: `@${mentioned.displayName}`, mentionedUserIds: [mentioned.user.id] })
      expect(answer.statusCode).toBe(400)
      expect(answer.json()).toEqual({ error: 'cannot_mention', message: 'Mention only the Event\'s Hosts and the Guests you can see' })
    }
    expect(await readInbox(maybe.headers)).toEqual([])
  })
})
