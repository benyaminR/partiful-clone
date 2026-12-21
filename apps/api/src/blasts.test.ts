import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { activityFeedSchema, blastSchema, eventSchema, notificationInboxSchema, sessionSchema, type GuestStatus } from '@partiful-clone/shared'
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

const rooftop = { title: 'Rooftop drinks', startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), timezone: 'America/New_York' }

async function createPublishedEvent(headers: AuthorizationHeaders, settings: object = {}) {
  const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: { ...rooftop, ...settings } })).json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

/**
 * Makes a new User a Guest of the Event in `guestStatus`. Going, Maybe and Can't Go are RSVPs; the other Guest Statuses
 * come from inviting, approving or the Waitlist, so the test writes those Guests itself.
 */
async function addGuest(eventId: string, guestStatus: GuestStatus) {
  const guest = await signUpUser()
  if (guestStatus === 'Going' || guestStatus === 'Maybe' || guestStatus === 'Can\'t Go') {
    await app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers: guest.headers, payload: { guestStatus } })
  } else {
    await sql`insert into guests (event_id, user_id, status) values (${eventId}, ${guest.user.id}, ${guestStatus})`
  }
  return guest
}

/** One Guest of the Event in every Guest Status. */
async function addGuestInEveryStatus(eventId: string) {
  return {
    going: await addGuest(eventId, 'Going'),
    maybe: await addGuest(eventId, 'Maybe'),
    cantGo: await addGuest(eventId, 'Can\'t Go'),
    invited: await addGuest(eventId, 'Invited'),
    waitlisted: await addGuest(eventId, 'Waitlisted'),
    pending: await addGuest(eventId, 'Pending'),
    declined: await addGuest(eventId, 'Declined'),
  }
}

const sendBlast = (headers: AuthorizationHeaders, eventId: string, payload: object) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/blasts`, headers, payload })

const blastNotifications = async (headers: AuthorizationHeaders) =>
  notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json())
    .notifications.filter(({ kind }) => kind === 'Blast')

const viewActivityFeed = async (headers: AuthorizationHeaders, eventId: string) =>
  activityFeedSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}/activity-feed`, headers })).json())

/** Which of the Guests got a Notification of the Blast, by name. */
async function notifiedGuests(guests: Record<string, { headers: AuthorizationHeaders }>) {
  const notified: string[] = []
  for (const [name, guest] of Object.entries(guests)) {
    if ((await blastNotifications(guest.headers)).length > 0) notified.push(name)
  }
  return notified
}

describe('POST /events/:id/blasts', () => {
  it('sends the Host\'s Blast to the Going Guests only, as a Notification', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guests = await addGuestInEveryStatus(event.id)

    const answer = await sendBlast(host.headers, event.id, { text: 'Doors at 7', recipients: ['Going'] })

    expect(answer.statusCode).toBe(201)
    expect(blastSchema.parse(answer.json())).toMatchObject({
      eventId: event.id, author: { id: host.user.id, displayName: host.displayName }, text: 'Doors at 7', imageUrl: null, recipients: ['Going'], recipientCount: 1, replies: [],
    })
    expect(await notifiedGuests(guests)).toEqual(['going'])
    expect(await blastNotifications(guests.going.headers)).toEqual([
      expect.objectContaining({ eventId: event.id, text: `${host.displayName} sent a Blast about Rooftop drinks: Doors at 7` }),
    ])
    expect(await blastNotifications(host.headers)).toEqual([])
  })
})

describe('Blast recipients', () => {
  it.each([
    { recipients: ['Maybe'], notified: ['maybe'] },
    { recipients: ['Invited'], notified: ['invited'] },
    { recipients: ['Waitlisted'], notified: ['waitlisted'] },
    { recipients: ['Going', 'Maybe'], notified: ['going', 'maybe'] },
    { recipients: ['All'], notified: ['going', 'maybe', 'cantGo', 'invited', 'waitlisted'] },
    { recipients: ['All', 'Going'], notified: ['going', 'maybe', 'cantGo', 'invited', 'waitlisted'] },
  ])('sends a Blast to $recipients to the Guests $notified', async ({ recipients, notified }) => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guests = await addGuestInEveryStatus(event.id)

    const blast = blastSchema.parse((await sendBlast(host.headers, event.id, { text: 'Doors at 7', recipients })).json())

    expect(await notifiedGuests(guests)).toEqual(notified)
    expect(blast.recipientCount).toBe(notified.length)
  })

  it('never sends a Blast to Pending or Declined Guests', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const pending = await addGuest(event.id, 'Pending')
    const declined = await addGuest(event.id, 'Declined')

    await sendBlast(host.headers, event.id, { text: 'Doors at 7', recipients: ['All'] })

    expect(await notifiedGuests({ pending, declined })).toEqual([])
  })

  it('lets a Cohost send a Blast, which does not come back to them', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const cohost = await addGuest(event.id, 'Going')
    await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })
    const going = await addGuest(event.id, 'Going')

    const answer = await sendBlast(cohost.headers, event.id, { text: 'Doors at 7', recipients: ['Going'] })

    expect(answer.statusCode).toBe(201)
    expect(await notifiedGuests({ cohost, going })).toEqual(['going'])
  })

  it('sends no Notification to a recipient who muted the Event, but still shows them the Blast', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await addGuest(event.id, 'Going')
    await app.inject({ method: 'PUT', url: `/events/${event.id}/mute`, headers: going.headers, payload: { isMuted: true } })

    await sendBlast(host.headers, event.id, { text: 'Doors at 7', recipients: ['Going'] })

    expect(await blastNotifications(going.headers)).toEqual([])
    expect((await viewActivityFeed(going.headers, event.id)).blasts.map(({ text }) => text)).toEqual(['Doors at 7'])
  })

  it('does not let a Guest send a Blast', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await addGuest(event.id, 'Going')
    const maybe = await addGuest(event.id, 'Maybe')

    const answer = await sendBlast(going.headers, event.id, { text: 'Hi all', recipients: ['All'] })

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_host', message: 'Only the Event\'s Host and Cohosts can send a Blast' })
    expect(await notifiedGuests({ maybe })).toEqual([])
  })

  it('refuses a Blast without Blast Recipients', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await sendBlast(host.headers, event.id, { text: 'Doors at 7', recipients: [] })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Pick who gets the Blast' })
  })
})

describe('Blasts on the Activity Feed', () => {
  it('pins a Blast to the feed of its recipients only, and of the Event\'s Hosts', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await addGuest(event.id, 'Going')
    const maybe = await addGuest(event.id, 'Maybe')
    const viewer = await signUpUser()

    await sendBlast(host.headers, event.id, { text: 'Going only', recipients: ['Going'] })
    await sendBlast(host.headers, event.id, { text: 'Maybe only', recipients: ['Maybe'] })

    expect((await viewActivityFeed(going.headers, event.id)).blasts.map(({ text }) => text)).toEqual(['Going only'])
    expect((await viewActivityFeed(maybe.headers, event.id)).blasts.map(({ text }) => text)).toEqual(['Maybe only'])
    expect((await viewActivityFeed(viewer.headers, event.id)).blasts).toEqual([])
    expect((await viewActivityFeed(host.headers, event.id)).blasts.map(({ text }) => text)).toEqual(['Maybe only', 'Going only'])
  })

  it('keeps a Blast to the Guests it went to: a Guest who RSVPs Going later does not get it', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await sendBlast(host.headers, event.id, { text: 'Doors at 7', recipients: ['Going'] })

    const late = await addGuest(event.id, 'Going')

    expect((await viewActivityFeed(late.headers, event.id)).blasts).toEqual([])
    expect(await blastNotifications(late.headers)).toEqual([])
  })

  it('does not post a Blast among the Comments', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await addGuest(event.id, 'Going')

    await sendBlast(host.headers, event.id, { text: 'Doors at 7', recipients: ['Going'] })

    expect((await viewActivityFeed(going.headers, event.id)).comments).toEqual([])
  })
})

/** The first bytes of a PNG file: enough for the API, which stores images as they come. */
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])

const uploadBlastImage = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/blast-images`, headers: { ...headers, 'content-type': 'image/png' }, payload: PNG_BYTES })

describe('Blast images', () => {
  it('sends a Blast with the image the Host uploaded for it', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await addGuest(event.id, 'Going')

    const uploaded = await uploadBlastImage(host.headers, event.id)
    expect(uploaded.statusCode).toBe(201)
    const { imageId } = uploaded.json<{ imageId: string }>()
    await sendBlast(host.headers, event.id, { text: 'The venue', recipients: ['Going'], imageId })

    const [blast] = (await viewActivityFeed(going.headers, event.id)).blasts
    expect(blast?.imageUrl).toBe(`/blast-images/${event.id}/${imageId}`)
    const image = await app.inject({ method: 'GET', url: blast!.imageUrl! })
    expect(image.statusCode).toBe(200)
    expect(image.headers['content-type']).toBe('image/png')
    expect(image.rawPayload).toEqual(PNG_BYTES)
  })

  it('refuses a Blast with an image that was never uploaded', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await sendBlast(host.headers, event.id, { text: 'The venue', recipients: ['All'], imageId: randomUUID() })

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'blast_image_not_found', message: 'This image does not exist' })
  })

  it('refuses a Blast with an image uploaded for another Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const otherEvent = await createPublishedEvent(host.headers)
    const { imageId } = (await uploadBlastImage(host.headers, otherEvent.id)).json<{ imageId: string }>()

    const answer = await sendBlast(host.headers, event.id, { text: 'The venue', recipients: ['All'], imageId })

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'blast_image_not_found', message: 'This image does not exist' })
  })

  it('does not let a Guest upload a Blast image', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await addGuest(event.id, 'Going')

    expect((await uploadBlastImage(going.headers, event.id)).statusCode).toBe(403)
  })
})

const replyToBlast = (headers: AuthorizationHeaders, eventId: string, blastId: string, payload: object) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/blasts/${blastId}/replies`, headers, payload })

describe('POST /events/:id/blasts/:blastId/replies', () => {
  it('lets a recipient reply in the feed, and tells the Blast\'s author', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const invited = await addGuest(event.id, 'Invited')
    const blast = blastSchema.parse((await sendBlast(host.headers, event.id, { text: 'Coming?', recipients: ['Invited'] })).json())

    const answer = await replyToBlast(invited.headers, event.id, blast.id, { text: '  Yes!  ' })

    expect(answer.statusCode).toBe(201)
    expect(answer.json()).toMatchObject({ parentId: blast.id, author: { id: invited.user.id, displayName: invited.displayName }, text: 'Yes!' })
    const [seen] = (await viewActivityFeed(host.headers, event.id)).blasts
    expect(seen?.replies.map(({ text }) => text)).toEqual(['Yes!'])
    const inbox = notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers: host.headers })).json())
    expect(inbox.notifications).toEqual([
      expect.objectContaining({ kind: 'Comment reply', eventId: event.id, text: `${invited.displayName} replied to your Blast on Rooftop drinks` }),
    ])
  })

  it('shows replies to every recipient of the Blast', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const first = await addGuest(event.id, 'Going')
    const second = await addGuest(event.id, 'Going')
    const blast = blastSchema.parse((await sendBlast(host.headers, event.id, { text: 'Doors at 7', recipients: ['Going'] })).json())

    await replyToBlast(first.headers, event.id, blast.id, { text: 'See you' })
    await replyToBlast(host.headers, event.id, blast.id, { text: 'Bring snacks' })

    const [seen] = (await viewActivityFeed(second.headers, event.id)).blasts
    expect(seen?.replies.map(({ text }) => text)).toEqual(['See you', 'Bring snacks'])
  })

  it('does not let a Guest who did not get the Blast reply to it', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const maybe = await addGuest(event.id, 'Maybe')
    const blast = blastSchema.parse((await sendBlast(host.headers, event.id, { text: 'Doors at 7', recipients: ['Going'] })).json())

    const answer = await replyToBlast(maybe.headers, event.id, blast.id, { text: 'Me too?' })

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'blast_not_found', message: 'This Blast does not exist' })
  })

  it('refuses a reply to a reply: replies are one level deep, and a reply to a Blast is not a Comment', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await addGuest(event.id, 'Going')
    const blast = blastSchema.parse((await sendBlast(host.headers, event.id, { text: 'Doors at 7', recipients: ['Going'] })).json())
    const reply = (await replyToBlast(going.headers, event.id, blast.id, { text: 'See you' })).json<{ id: string }>()

    const answer = await app.inject({ method: 'POST', url: `/events/${event.id}/comments`, headers: host.headers, payload: { text: 'Great', parentId: reply.id } })

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toMatchObject({ error: 'comment_not_found' })
  })
})
