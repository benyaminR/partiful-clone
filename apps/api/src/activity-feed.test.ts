import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { activityFeedSchema, activityFeedUpdateSchema, commentSchema, eventSchema, notificationInboxSchema, sessionSchema, type GuestStatus } from '@partiful-clone/shared'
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

const rooftop = { title: 'Rooftop drinks', startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), timezone: 'America/New_York' }

async function createDraftEvent(headers: AuthorizationHeaders, settings: object = {}) {
  return eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: { ...rooftop, ...settings } })).json())
}

async function createPublishedEvent(headers: AuthorizationHeaders, settings: object = {}) {
  const event = await createDraftEvent(headers, settings)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: GuestStatus) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const postComment = (headers: AuthorizationHeaders, eventId: string, payload: object) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/comments`, headers, payload })

const viewActivityFeed = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/activity-feed`, headers })

/** Makes `userId` an Invited Guest. Inviting has no route yet, so the test writes the Guest itself. */
const addInvitedGuest = (eventId: string, userId: string) =>
  sql`insert into guests (event_id, user_id, status) values (${eventId}, ${userId}, 'Invited')`

async function addCohost(host: AuthorizationHeaders, eventId: string) {
  const cohost = await signUpGuest(eventId, 'Can\'t Go')
  await app.inject({ method: 'POST', url: `/events/${eventId}/cohosts`, headers: host, payload: { userId: cohost.user.id } })
  return cohost
}

/** Opens the Event's live Activity Feed socket, as the Event page does while it is open. */
const openLiveActivityFeed = (headers: AuthorizationHeaders, eventId: string) =>
  app.injectWS(`/events/${eventId}/activity-feed/live`, { headers })

/** What the socket receives next, parsed as an Activity Feed update. */
const nextUpdate = (socket: Awaited<ReturnType<typeof openLiveActivityFeed>>) =>
  new Promise((resolve) => socket.once('message', (data) => resolve(activityFeedUpdateSchema.parse(JSON.parse(String(data))))))

async function signUpGuest(eventId: string, guestStatus: GuestStatus) {
  const guest = await signUpUser()
  await rsvp(guest.headers, eventId, guestStatus)
  return guest
}

describe('POST /events/:id/comments', () => {
  it('posts a Going Guest\'s Comment to the Activity Feed, signed with their name', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    const answer = await postComment(guest.headers, event.id, { text: '  Can\'t wait!  ' })

    expect(answer.statusCode).toBe(201)
    const comment = commentSchema.parse(answer.json())
    expect(comment).toMatchObject({ eventId: event.id, parentId: null, author: { id: guest.user.id, displayName: guest.displayName }, text: 'Can\'t wait!' })
    const feed = activityFeedSchema.parse((await viewActivityFeed(host.headers, event.id)).json())
    expect(feed.comments).toEqual([{ ...comment, replies: [] }])
  })
})

describe('Activity Feed order and replies', () => {
  it('lists Comments in chronological order, each with its replies one level deep', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    const first = commentSchema.parse((await postComment(host.headers, event.id, { text: 'Doors at 7' })).json())
    const second = commentSchema.parse((await postComment(guest.headers, event.id, { text: 'Bring snacks?' })).json())
    const reply = commentSchema.parse((await postComment(guest.headers, event.id, { text: 'Perfect', parentId: first.id })).json())
    const third = commentSchema.parse((await postComment(host.headers, event.id, { text: 'Yes please', parentId: second.id })).json())
    const lateReply = commentSchema.parse((await postComment(host.headers, event.id, { text: 'See you', parentId: first.id })).json())

    const feed = activityFeedSchema.parse((await viewActivityFeed(guest.headers, event.id)).json())

    expect(reply.parentId).toBe(first.id)
    expect(feed.comments.map(({ text, replies }) => [text, replies.map(({ text }) => text)])).toEqual([
      ['Doors at 7', ['Perfect', 'See you']],
      ['Bring snacks?', ['Yes please']],
    ])
    expect(feed.comments[0]?.replies).toEqual([reply, lateReply])
    expect(feed.comments[1]?.replies).toEqual([third])
  })

  it('refuses a reply to a reply: replies are one level deep', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const comment = commentSchema.parse((await postComment(host.headers, event.id, { text: 'Doors at 7' })).json())
    const reply = commentSchema.parse((await postComment(host.headers, event.id, { text: 'Or 8', parentId: comment.id })).json())

    const answer = await postComment(host.headers, event.id, { text: 'Which?', parentId: reply.id })

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'reply_to_reply', message: 'Replies are one level deep: reply to the Comment instead' })
  })

  it('refuses a reply to a Comment that is not on the Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const otherEvent = await createPublishedEvent(host.headers)
    const elsewhere = commentSchema.parse((await postComment(host.headers, otherEvent.id, { text: 'Elsewhere' })).json())

    for (const parentId of [elsewhere.id, randomUUID()]) {
      const answer = await postComment(host.headers, event.id, { text: 'Hi', parentId })
      expect(answer.statusCode).toBe(404)
      expect(answer.json()).toEqual({ error: 'comment_not_found', message: 'This Comment does not exist' })
    }
  })

  it('refuses a blank Comment', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await postComment(host.headers, event.id, { text: '   ' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Write something to post' })
  })

  it('notifies a Comment\'s author of a reply from someone else', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')
    const comment = commentSchema.parse((await postComment(guest.headers, event.id, { text: 'Bring snacks?' })).json())

    await postComment(guest.headers, event.id, { text: 'Anyone?', parentId: comment.id })
    await postComment(host.headers, event.id, { text: 'Yes please', parentId: comment.id })

    const inbox = notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers: guest.headers })).json())
    expect(inbox.notifications).toMatchObject([{ kind: 'Comment reply', eventId: event.id, text: `${host.displayName} replied to your Comment on Rooftop drinks` }])
    const hostInbox = notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers: host.headers })).json())
    expect(hostInbox.notifications).toEqual([])
  })
})

describe('Comment permissions (SPEC 2.3)', () => {
  it('lets the Host, a Cohost and Going or Maybe Guests comment', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const cohost = await addCohost(host.headers, event.id)
    const going = await signUpGuest(event.id, 'Going')
    const maybe = await signUpGuest(event.id, 'Maybe')

    for (const { headers } of [host, cohost, going, maybe]) {
      expect((await postComment(headers, event.id, { text: 'Hi!' })).statusCode).toBe(201)
      expect(activityFeedSchema.parse((await viewActivityFeed(headers, event.id)).json()).viewerCanComment).toBe(true)
    }
  })

  it('lets every other Guest and viewer of the Event read the Activity Feed but not comment', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { capacity: 1, waitlistEnabled: true })
    await postComment(host.headers, event.id, { text: 'Welcome!' })
    await signUpGuest(event.id, 'Going')
    const cantGo = await signUpGuest(event.id, 'Can\'t Go')
    const waitlisted = await signUpGuest(event.id, 'Going')
    const invited = await signUpUser()
    await addInvitedGuest(event.id, invited.user.id)
    const viewer = await signUpUser()

    for (const { headers } of [cantGo, waitlisted, invited, viewer]) {
      const feed = activityFeedSchema.parse((await viewActivityFeed(headers, event.id)).json())
      expect(feed.comments.map(({ text }) => text)).toEqual(['Welcome!'])
      expect(feed.viewerCanComment).toBe(false)

      const answer = await postComment(headers, event.id, { text: 'Me too!' })
      expect(answer.statusCode).toBe(403)
      expect(answer.json()).toEqual({ error: 'cannot_comment', message: 'Only Hosts and Going or Maybe Guests can comment' })
    }
  })

  it('does not let a Pending Guest comment', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, { requiresGuestApproval: true })
    const pending = await signUpGuest(event.id, 'Going')

    expect((await postComment(pending.headers, event.id, { text: 'Let me in!' })).statusCode).toBe(403)
  })

  it('keeps a Cancelled Event\'s Activity Feed open to the same Users', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await signUpGuest(event.id, 'Going')
    const cantGo = await signUpGuest(event.id, 'Can\'t Go')
    await app.inject({ method: 'POST', url: `/events/${event.id}/cancel`, headers: host.headers })

    expect((await postComment(host.headers, event.id, { text: 'Sorry, all' })).statusCode).toBe(201)
    expect((await postComment(going.headers, event.id, { text: 'Next time!' })).statusCode).toBe(201)
    expect((await postComment(cantGo.headers, event.id, { text: 'Oh no' })).statusCode).toBe(403)
  })

  it('hides a Draft\'s Activity Feed from everyone but its Hosts', async () => {
    const host = await signUpUser()
    const event = await createDraftEvent(host.headers)
    const viewer = await signUpUser()

    expect((await postComment(host.headers, event.id, { text: 'Note to self' })).statusCode).toBe(201)
    expect((await viewActivityFeed(viewer.headers, event.id)).statusCode).toBe(404)
    expect((await postComment(viewer.headers, event.id, { text: 'Hi' })).statusCode).toBe(404)
  })

  it('answers 401 to a request without a signed-in User', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await viewActivityFeed({}, event.id)).statusCode).toBe(401)
    expect((await postComment({}, event.id, { text: 'Hi' })).statusCode).toBe(401)
  })
})

describe('GET /events/:id/activity-feed/live', () => {
  it('sends every new Comment and reply to the Users who have the Event page open', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')
    const viewer = await signUpUser()
    const guestSocket = await openLiveActivityFeed(guest.headers, event.id)
    const viewerSocket = await openLiveActivityFeed(viewer.headers, event.id)

    const guestReceives = nextUpdate(guestSocket)
    const viewerReceives = nextUpdate(viewerSocket)
    const comment = commentSchema.parse((await postComment(host.headers, event.id, { text: 'Doors at 7' })).json())

    expect(await guestReceives).toEqual({ kind: 'Comment posted', comment })
    expect(await viewerReceives).toEqual({ kind: 'Comment posted', comment })

    const replyReceived = nextUpdate(viewerSocket)
    const reply = commentSchema.parse((await postComment(guest.headers, event.id, { text: 'Perfect', parentId: comment.id })).json())
    expect(await replyReceived).toEqual({ kind: 'Comment posted', comment: reply })

    guestSocket.terminate()
    viewerSocket.terminate()
  })

  it('sends nothing about another Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const otherEvent = await createPublishedEvent(host.headers)
    const socket = await openLiveActivityFeed(host.headers, event.id)
    const received: unknown[] = []
    socket.on('message', (data) => received.push(JSON.parse(String(data))))

    await postComment(host.headers, otherEvent.id, { text: 'Elsewhere' })
    const comment = commentSchema.parse((await postComment(host.headers, event.id, { text: 'Here' })).json())
    await expect.poll(() => received).toEqual([{ kind: 'Comment posted', comment }])

    socket.terminate()
  })

  it('refuses a socket without a signed-in User', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    await expect(openLiveActivityFeed({}, event.id)).rejects.toThrow('Unexpected server response: 401')
    await expect(openLiveActivityFeed({ authorization: 'Bearer not-a-token' }, event.id)).rejects.toThrow('Unexpected server response: 401')
  })

  it('refuses a socket for an Event the User can\'t see', async () => {
    const host = await signUpUser()
    const draft = await createDraftEvent(host.headers)
    const viewer = await signUpUser()

    await expect(openLiveActivityFeed(viewer.headers, draft.id)).rejects.toThrow('Unexpected server response: 404')
    await expect(openLiveActivityFeed(viewer.headers, randomUUID())).rejects.toThrow('Unexpected server response: 404')
  })
})

describe('Comments with a GIF', () => {
  it('posts a GIF from the GIF picker, with or without text, and shows it on the Activity Feed', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    const answer = await postComment(guest.headers, event.id, { gifId: 'l0MYt5jPR6QX5pnqM' })

    expect(answer.statusCode).toBe(201)
    const comment = commentSchema.parse(answer.json())
    expect(comment).toMatchObject({ text: '', gif: { id: 'l0MYt5jPR6QX5pnqM', url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' }, photo: null })
    const reply = commentSchema.parse((await postComment(host.headers, event.id, { text: 'Ha!', gifId: 'xT9IgG50Fb7Mi0prBC', parentId: comment.id })).json())
    expect(reply.gif).toEqual({ id: 'xT9IgG50Fb7Mi0prBC', url: 'https://media.giphy.com/media/xT9IgG50Fb7Mi0prBC/giphy.gif' })
    const feed = activityFeedSchema.parse((await viewActivityFeed(host.headers, event.id)).json())
    expect(feed.comments).toEqual([{ ...comment, replies: [reply] }])
  })

  it('refuses a GIF that is not a Giphy id', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await postComment(host.headers, event.id, { gifId: 'https://example.com/a.gif' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Pick a GIF from the GIF picker' })
  })
})
