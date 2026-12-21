import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { approvalQueueSchema, eventPageSchema, eventSchema, notificationInboxSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

type AuthorizationHeaders = Record<string, string>

/** Signs up a new User as `<emailName>@example.com`, shown by `emailName` until profiles have names. */
async function signUpUser() {
  const emailName = `user-${randomUUID()}`
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `${emailName}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, emailName, headers: { authorization: `Bearer ${session.accessToken}` } }
}

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

/** Has the Host create and publish an Event that requires Guest Approval. */
async function createApprovalEvent(headers: AuthorizationHeaders, payload: object = rooftop) {
  const answer = await app.inject({ method: 'POST', url: '/events', headers, payload: { ...payload, requiresGuestApproval: true } })
  const event = eventSchema.parse(answer.json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const inbox = async (headers: AuthorizationHeaders) =>
  notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json()).notifications
    .map(({ kind, eventId, text }) => ({ kind, eventId, text }))

const viewApprovalQueue = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/approval-queue`, headers })

const decide = (headers: AuthorizationHeaders, eventId: string, guestId: string, decision: 'approve' | 'decline') =>
  app.inject({ method: 'POST', url: `/events/${eventId}/guests/${guestId}/${decision}`, headers })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

const NOT_A_HOST = { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' }

const noGuests = { Invited: 0, Going: 0, Maybe: 0, 'Can\'t Go': 0, Pending: 0, Declined: 0, Waitlisted: 0 }

describe('Require Guest Approval', () => {
  it('is off for a new Event and on when its Host asks for it', async () => {
    const host = await signUpUser()

    const plain = await app.inject({ method: 'POST', url: '/events', headers: host.headers, payload: rooftop })
    const approval = await app.inject({ method: 'POST', url: '/events', headers: host.headers, payload: { ...rooftop, requiresGuestApproval: true } })

    expect(plain.json()).toMatchObject({ requiresGuestApproval: false })
    expect(approval.json()).toMatchObject({ requiresGuestApproval: true })
  })

  it('is turned on when the Host edits the Event', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers: host.headers, payload: rooftop })).json())
    await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers: host.headers })

    const edited = await app.inject({ method: 'PUT', url: `/events/${event.id}`, headers: host.headers, payload: { ...rooftop, requiresGuestApproval: true } })

    expect(edited.json()).toMatchObject({ requiresGuestApproval: true })
    expect((await rsvp(guest.headers, event.id, 'Going')).json()).toMatchObject({ viewerGuestStatus: 'Pending' })
  })

  it.each(['Going', 'Maybe'])('makes a Guest who RSVPs %s Pending', async (guestStatus) => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)

    const answer = await rsvp(guest.headers, event.id, guestStatus)

    expect(answer.statusCode).toBe(200)
    const page = eventPageSchema.parse(answer.json())
    expect(page.viewerGuestStatus).toBe('Pending')
    expect(page.guestListPreview).toEqual({ counts: { ...noGuests, Pending: 1 }, guests: [] })
  })

  it('notifies the Host when a Guest asks to join', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)

    await rsvp(guest.headers, event.id, 'Going')

    expect(await inbox(host.headers)).toEqual([{ kind: 'Approval request', eventId: event.id, text: `${guest.emailName} asked to join Rooftop drinks` }])
  })

  it('notifies the Host once when a Pending Guest changes their RSVP', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await rsvp(guest.headers, event.id, 'Maybe')

    expect(answer.json()).toMatchObject({ viewerGuestStatus: 'Pending' })
    expect(await inbox(host.headers)).toHaveLength(1)
  })

  it('lets a Guest RSVP Can\'t Go without approval', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)

    const answer = await rsvp(guest.headers, event.id, 'Can\'t Go')

    expect(answer.json()).toMatchObject({ viewerGuestStatus: 'Can\'t Go', guestListPreview: { counts: { ...noGuests, 'Can\'t Go': 1 } } })
    expect(await inbox(host.headers)).toEqual([])
  })

  it('lets the Host RSVP to their own Event without approval', async () => {
    const host = await signUpUser()
    const event = await createApprovalEvent(host.headers)

    const answer = await rsvp(host.headers, event.id, 'Going')

    expect(answer.json()).toMatchObject({ viewerGuestStatus: 'Going' })
  })
})

describe('GET /events/:id/approval-queue', () => {
  it('lists the Pending Guests to the Host, longest Pending first, with the Guest Status each RSVP chose', async () => {
    const host = await signUpUser()
    const grace = await signUpUser()
    const alan = await signUpUser()
    const linus = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(grace.headers, event.id, 'Going')
    await rsvp(alan.headers, event.id, 'Maybe')
    await rsvp(linus.headers, event.id, 'Can\'t Go')

    const answer = await viewApprovalQueue(host.headers, event.id)

    expect(answer.statusCode).toBe(200)
    const { guests } = approvalQueueSchema.parse(answer.json())
    expect(guests.map(({ id, displayName, rsvpGuestStatus }) => ({ id, displayName, rsvpGuestStatus }))).toEqual([
      { id: grace.user.id, displayName: grace.emailName, rsvpGuestStatus: 'Going' },
      { id: alan.user.id, displayName: alan.emailName, rsvpGuestStatus: 'Maybe' },
    ])
  })

  it('shows the Approval Queue to no one but the Event\'s Hosts', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await viewApprovalQueue(guest.headers, event.id)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(NOT_A_HOST)
  })

  it('needs a signed-in User', async () => {
    const host = await signUpUser()
    const event = await createApprovalEvent(host.headers)

    const answer = await viewApprovalQueue({}, event.id)

    expect(answer.statusCode).toBe(401)
  })
})

describe('POST /events/:id/guests/:guestId/approve', () => {
  it.each(['Going', 'Maybe'])('gives a Pending Guest who RSVPd %s that Guest Status and takes them off the Approval Queue', async (guestStatus) => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, guestStatus)

    const answer = await decide(host.headers, event.id, guest.user.id, 'approve')

    expect(answer.statusCode).toBe(200)
    expect(approvalQueueSchema.parse(answer.json())).toEqual({ guests: [] })
    const page = await viewEventPage(guest.headers, event.id)
    expect(page.viewerGuestStatus).toBe(guestStatus)
    expect(page.guestListPreview.counts).toEqual({ ...noGuests, [guestStatus]: 1 })
  })

  it('Waitlists a Pending Guest approved as Going when the Event is full and its Waitlist is on', async () => {
    const host = await signUpUser()
    const going = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers, { ...rooftop, capacity: 1, waitlistEnabled: true })
    await rsvp(going.headers, event.id, 'Going')
    await decide(host.headers, event.id, going.user.id, 'approve')
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await decide(host.headers, event.id, guest.user.id, 'approve')

    expect(answer.statusCode).toBe(200)
    expect((await viewEventPage(guest.headers, event.id)).viewerGuestStatus).toBe('Waitlisted')
  })

  it('keeps a Pending Guest Pending when approving them as Going would exceed the Capacity and the Waitlist is off', async () => {
    const host = await signUpUser()
    const going = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers, { ...rooftop, capacity: 1 })
    await rsvp(going.headers, event.id, 'Going')
    await decide(host.headers, event.id, going.user.id, 'approve')
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await decide(host.headers, event.id, guest.user.id, 'approve')

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'event_full', message: 'Event is full' })
    expect((await viewEventPage(guest.headers, event.id)).viewerGuestStatus).toBe('Pending')
  })

  it('notifies the Guest that their RSVP was approved', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    await decide(host.headers, event.id, guest.user.id, 'approve')

    expect(await inbox(guest.headers)).toEqual([{ kind: 'Approval decision', eventId: event.id, text: 'Your RSVP to Rooftop drinks was approved' }])
  })

  it('lets an approved Guest change their RSVP between Going and Maybe without asking again', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')
    await decide(host.headers, event.id, guest.user.id, 'approve')

    const answer = await rsvp(guest.headers, event.id, 'Maybe')

    expect(answer.json()).toMatchObject({ viewerGuestStatus: 'Maybe' })
  })

  it('lets no one but the Event\'s Hosts approve', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await decide(guest.headers, event.id, guest.user.id, 'approve')

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(NOT_A_HOST)
    expect((await viewEventPage(guest.headers, event.id)).viewerGuestStatus).toBe('Pending')
  })

  it('approves only a Pending Guest', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Can\'t Go')

    const answer = await decide(host.headers, event.id, guest.user.id, 'approve')

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'not_pending', message: 'This Guest isn\'t waiting for approval' })
  })

  it('answers 404 for a User who is not a Guest of the Event', async () => {
    const host = await signUpUser()
    const stranger = await signUpUser()
    const event = await createApprovalEvent(host.headers)

    const answer = await decide(host.headers, event.id, stranger.user.id, 'approve')

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'guest_not_found', message: 'This Guest does not exist' })
  })
})

describe('POST /events/:id/guests/:guestId/decline', () => {
  it('makes a Pending Guest Declined and takes them off the Approval Queue', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await decide(host.headers, event.id, guest.user.id, 'decline')

    expect(answer.statusCode).toBe(200)
    expect(approvalQueueSchema.parse(answer.json())).toEqual({ guests: [] })
    const page = await viewEventPage(guest.headers, event.id)
    expect(page.viewerGuestStatus).toBe('Declined')
    expect(page.guestListPreview.counts).toEqual({ ...noGuests, Declined: 1 })
  })

  it('notifies the Guest that their RSVP was declined', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Maybe')

    await decide(host.headers, event.id, guest.user.id, 'decline')

    expect(await inbox(guest.headers)).toEqual([{ kind: 'Approval decision', eventId: event.id, text: 'Your RSVP to Rooftop drinks was declined' }])
  })

  it('lets no one but the Event\'s Hosts decline', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const other = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await decide(other.headers, event.id, guest.user.id, 'decline')

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual(NOT_A_HOST)
  })

  it('keeps a Declined Guest from asking again', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createApprovalEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')
    await decide(host.headers, event.id, guest.user.id, 'decline')

    const answer = await rsvp(guest.headers, event.id, 'Going')

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'declined', message: 'The Host declined your RSVP' })
    expect(await inbox(host.headers)).toHaveLength(1)
  })
})
