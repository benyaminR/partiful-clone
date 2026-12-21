import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventPageSchema, eventSchema, sessionSchema } from '@partiful-clone/shared'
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
async function signUpUser(emailName = `user-${randomUUID()}`) {
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `${emailName}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, emailName, headers: { authorization: `Bearer ${session.accessToken}` } }
}

const HOUR = 60 * 60 * 1000
const hoursFromNow = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString()

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

async function createEvent(headers: AuthorizationHeaders, payload: object = rooftop) {
  return eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload })).json())
}

async function createPublishedEvent(headers: AuthorizationHeaders, payload: object = rooftop) {
  const event = await createEvent(headers, payload)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

const noGuests = { Invited: 0, Going: 0, Maybe: 0, 'Can\'t Go': 0, Pending: 0, Declined: 0, Waitlisted: 0 }

const RSVPS_CLOSED = { error: 'rsvps_closed', message: 'This Event isn\'t accepting RSVPs' }

describe('POST /events/:id/rsvp', () => {
  it('makes the signed-in User a Going Guest', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await rsvp(guest.headers, event.id, 'Going')

    expect(answer.statusCode).toBe(200)
    const page = eventPageSchema.parse(answer.json())
    expect(page.viewerGuestStatus).toBe('Going')
    expect(page.guestListPreview).toEqual({
      counts: { ...noGuests, Going: 1 },
      guests: [{ id: guest.user.id, displayName: guest.emailName }],
    })
  })

  it.each(['Maybe', 'Can\'t Go'])('records an RSVP of %s', async (guestStatus) => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await rsvp(guest.headers, event.id, guestStatus)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ viewerGuestStatus: guestStatus, guestListPreview: { counts: { ...noGuests, [guestStatus]: 1 } } })
  })

  it('changes the Guest Status of a Guest who RSVPs again', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Going')

    const answer = await rsvp(guest.headers, event.id, 'Can\'t Go')

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ viewerGuestStatus: 'Can\'t Go', guestListPreview: { counts: { ...noGuests, 'Can\'t Go': 1 }, guests: [] } })
  })

  it('rejects a Guest Status a Guest cannot choose', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await rsvp(guest.headers, event.id, 'Pending')

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Choose Going, Maybe or Can\'t Go' })
  })

  it('hides a Draft from a User who is not its Host', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const draft = await createEvent(host.headers)

    const answer = await rsvp(guest.headers, draft.id, 'Going')

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'event_not_found', message: 'This Event does not exist' })
  })

  it('accepts no RSVP on a Draft, even from its Host', async () => {
    const host = await signUpUser()
    const draft = await createEvent(host.headers)

    const answer = await rsvp(host.headers, draft.id, 'Going')

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual(RSVPS_CLOSED)
  })

  it('accepts no RSVP on a Cancelled Event', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await sql`update events set status = 'Cancelled' where id = ${event.id}`

    const answer = await rsvp(guest.headers, event.id, 'Going')

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual(RSVPS_CLOSED)
  })

  it('accepts no RSVP once the Event has ended', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers, { ...rooftop, startsAt: hoursFromNow(-3), endsAt: hoursFromNow(-1) })

    const answer = await rsvp(guest.headers, event.id, 'Going')

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual(RSVPS_CLOSED)
  })

  it('treats an Event with no end as Past 6 hours after it starts', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const past = await createPublishedEvent(host.headers, { ...rooftop, startsAt: hoursFromNow(-7) })
    const ongoing = await createPublishedEvent(host.headers, { ...rooftop, startsAt: hoursFromNow(-5) })

    expect((await rsvp(guest.headers, past.id, 'Going')).statusCode).toBe(409)
    expect((await rsvp(guest.headers, ongoing.id, 'Going')).statusCode).toBe(200)
  })

  it('accepts an RSVP on an Event that has started but not ended', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers, { ...rooftop, startsAt: hoursFromNow(-10), endsAt: hoursFromNow(1) })

    expect((await rsvp(guest.headers, event.id, 'Going')).statusCode).toBe(200)
  })

  it('rejects a signed-out request', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await rsvp({}, event.id, 'Going')).statusCode).toBe(401)
  })

  it('answers 404 for an id that is not an Event', async () => {
    const guest = await signUpUser()

    expect((await rsvp(guest.headers, 'not-a-uuid', 'Going')).statusCode).toBe(404)
    expect((await rsvp(guest.headers, randomUUID(), 'Going')).statusCode).toBe(404)
  })
})

describe('GET /events/:id', () => {
  it('gives the Event\'s custom-scheme deep link', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await viewEventPage(host.headers, event.id)).link).toBe(`partiful-clone://e/${event.id}`)
  })

  it('says whether the Event accepts RSVPs: only Published, non-Past Events do', async () => {
    const host = await signUpUser()
    const draft = await createEvent(host.headers)
    const published = await createPublishedEvent(host.headers)
    const past = await createPublishedEvent(host.headers, { ...rooftop, startsAt: hoursFromNow(-3), endsAt: hoursFromNow(-1) })

    expect((await viewEventPage(host.headers, draft.id)).acceptsRsvps).toBe(false)
    expect((await viewEventPage(host.headers, published.id)).acceptsRsvps).toBe(true)
    expect((await viewEventPage(host.headers, past.id)).acceptsRsvps).toBe(false)
  })

  it('creates no Guest when a User opens the Event', async () => {
    const host = await signUpUser()
    const viewer = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const page = await viewEventPage(viewer.headers, event.id)

    expect(page.viewerGuestStatus).toBeNull()
    expect(page.guestListPreview).toEqual({ counts: noGuests, guests: [] })
  })

  it('counts Guests per Guest Status and stacks Going then Maybe Guests, earliest RSVP first', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const maybe = await signUpUser()
    const firstGoing = await signUpUser()
    const cantGo = await signUpUser()
    const secondGoing = await signUpUser()
    await rsvp(maybe.headers, event.id, 'Maybe')
    await rsvp(firstGoing.headers, event.id, 'Going')
    await rsvp(cantGo.headers, event.id, 'Can\'t Go')
    await rsvp(secondGoing.headers, event.id, 'Going')

    const page = await viewEventPage(host.headers, event.id)

    expect(page.viewerGuestStatus).toBeNull()
    expect(page.guestListPreview).toEqual({
      counts: { ...noGuests, Going: 2, Maybe: 1, 'Can\'t Go': 1 },
      guests: [
        { id: firstGoing.user.id, displayName: firstGoing.emailName },
        { id: secondGoing.user.id, displayName: secondGoing.emailName },
        { id: maybe.user.id, displayName: maybe.emailName },
      ],
    })
  })

  it('stacks at most 5 avatars while counting every Guest', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    for (let index = 0; index < 6; index++) await rsvp((await signUpUser()).headers, event.id, 'Going')

    const page = await viewEventPage(host.headers, event.id)

    expect(page.guestListPreview.counts.Going).toBe(6)
    expect(page.guestListPreview.guests).toHaveLength(5)
  })

  it('gives the viewer\'s own Guest Status', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await rsvp(guest.headers, event.id, 'Maybe')

    expect((await viewEventPage(guest.headers, event.id)).viewerGuestStatus).toBe('Maybe')
  })
})

const homeTab = async (headers: AuthorizationHeaders, tab: string) => {
  const answer = await app.inject({ method: 'GET', url: `/home/${tab}`, headers })
  expect(answer.statusCode).toBe(200)
  return (answer.json() as { events: { title: string }[] }).events.map(({ title }) => title)
}

/** Makes `userId` an Invited Guest. Inviting has no route yet, so the test writes the Guest itself. */
const addInvitedGuest = (eventId: string, userId: string) =>
  sql`insert into guests (event_id, user_id, status) values (${eventId}, ${userId}, 'Invited')`

describe('GET /home/next-up', () => {
  it('shows upcoming Events the viewer is Going or Maybe to or hosts, soonest first', async () => {
    const viewer = await signUpUser()
    const other = await signUpUser()
    const going = await createPublishedEvent(other.headers, { ...rooftop, title: 'Going', startsAt: hoursFromNow(72) })
    const maybe = await createPublishedEvent(other.headers, { ...rooftop, title: 'Maybe', startsAt: hoursFromNow(24) })
    await createPublishedEvent(viewer.headers, { ...rooftop, title: 'Hosting', startsAt: hoursFromNow(48) })
    const ongoing = await createPublishedEvent(other.headers, { ...rooftop, title: 'Ongoing', startsAt: hoursFromNow(-2) })
    await rsvp(viewer.headers, going.id, 'Going')
    await rsvp(viewer.headers, maybe.id, 'Maybe')
    await rsvp(viewer.headers, ongoing.id, 'Going')

    expect(await homeTab(viewer.headers, 'next-up')).toEqual(['Ongoing', 'Maybe', 'Hosting', 'Going'])
  })

  it('leaves out Can\'t Go and Invited Events, Drafts, Past Events and Events the viewer has no part in', async () => {
    const viewer = await signUpUser()
    const other = await signUpUser()
    const cantGo = await createPublishedEvent(other.headers, { ...rooftop, title: 'Can\'t Go', startsAt: hoursFromNow(24) })
    const invited = await createPublishedEvent(other.headers, { ...rooftop, title: 'Invited', startsAt: hoursFromNow(24) })
    const past = await createPublishedEvent(other.headers, { ...rooftop, title: 'Past', startsAt: hoursFromNow(-5) })
    await createEvent(viewer.headers, { ...rooftop, title: 'Draft', startsAt: hoursFromNow(24) })
    await createPublishedEvent(viewer.headers, { ...rooftop, title: 'Past hosted', startsAt: hoursFromNow(-30), endsAt: hoursFromNow(-28) })
    await createPublishedEvent(other.headers, { ...rooftop, title: 'Not mine', startsAt: hoursFromNow(24) })
    await rsvp(viewer.headers, cantGo.id, 'Can\'t Go')
    await addInvitedGuest(invited.id, viewer.user.id)
    await rsvp(viewer.headers, past.id, 'Going')
    await sql`update events set starts_at = ${hoursFromNow(-7)} where id = ${past.id}`

    expect(await homeTab(viewer.headers, 'next-up')).toEqual([])
  })

  it('rejects a signed-out request', async () => {
    expect((await app.inject({ method: 'GET', url: '/home/next-up' })).statusCode).toBe(401)
  })
})

describe('GET /home/invites', () => {
  it('shows upcoming Events the viewer is Invited to, soonest first', async () => {
    const viewer = await signUpUser()
    const host = await signUpUser()
    const later = await createPublishedEvent(host.headers, { ...rooftop, title: 'Later', startsAt: hoursFromNow(48) })
    const sooner = await createPublishedEvent(host.headers, { ...rooftop, title: 'Sooner', startsAt: hoursFromNow(24) })
    await addInvitedGuest(later.id, viewer.user.id)
    await addInvitedGuest(sooner.id, viewer.user.id)

    expect(await homeTab(viewer.headers, 'invites')).toEqual(['Sooner', 'Later'])
  })

  it('leaves out an Event once the Invited Guest RSVPs, and Past Events', async () => {
    const viewer = await signUpUser()
    const host = await signUpUser()
    const answered = await createPublishedEvent(host.headers, { ...rooftop, title: 'Answered', startsAt: hoursFromNow(24) })
    const past = await createPublishedEvent(host.headers, { ...rooftop, title: 'Past', startsAt: hoursFromNow(-30), endsAt: hoursFromNow(-28) })
    await createPublishedEvent(host.headers, { ...rooftop, title: 'Not invited', startsAt: hoursFromNow(24) })
    await addInvitedGuest(answered.id, viewer.user.id)
    await addInvitedGuest(past.id, viewer.user.id)
    await rsvp(viewer.headers, answered.id, 'Going')

    expect(await homeTab(viewer.headers, 'invites')).toEqual([])
  })

  it('rejects a signed-out request', async () => {
    expect((await app.inject({ method: 'GET', url: '/home/invites' })).statusCode).toBe(401)
  })
})

describe('GET /home/past', () => {
  it('shows Past Events the viewer was Going to or hosted, most recent first', async () => {
    const viewer = await signUpUser()
    const other = await signUpUser()
    const going = await createPublishedEvent(other.headers, { ...rooftop, title: 'Going', startsAt: hoursFromNow(1) })
    await createPublishedEvent(viewer.headers, { ...rooftop, title: 'Hosted', startsAt: hoursFromNow(-30), endsAt: hoursFromNow(-28) })
    const noEnd = await createPublishedEvent(other.headers, { ...rooftop, title: 'No end', startsAt: hoursFromNow(1) })
    await rsvp(viewer.headers, going.id, 'Going')
    await rsvp(viewer.headers, noEnd.id, 'Going')
    // RSVPs close once an Event is Past, so the Guests RSVP first and the Events then move into the past.
    await sql`update events set starts_at = ${hoursFromNow(-50)}, ends_at = ${hoursFromNow(-48)} where id = ${going.id}`
    await sql`update events set starts_at = ${hoursFromNow(-7)} where id = ${noEnd.id}`

    expect(await homeTab(viewer.headers, 'past')).toEqual(['No end', 'Hosted', 'Going'])
  })

  it('leaves out upcoming and ongoing Events, Maybe, Can\'t Go and Invited Events, Drafts and Cancelled Events', async () => {
    const viewer = await signUpUser()
    const other = await signUpUser()
    const ended = { ...rooftop, startsAt: hoursFromNow(-30), endsAt: hoursFromNow(-28) }
    await createPublishedEvent(viewer.headers, { ...rooftop, title: 'Upcoming', startsAt: hoursFromNow(24) })
    await createPublishedEvent(viewer.headers, { ...rooftop, title: 'Ongoing', startsAt: hoursFromNow(-5) })
    await createEvent(viewer.headers, { ...ended, title: 'Draft' })
    const cancelled = await createPublishedEvent(viewer.headers, { ...ended, title: 'Cancelled' })
    await sql`update events set status = 'Cancelled' where id = ${cancelled.id}`
    const maybe = await createPublishedEvent(other.headers, { ...rooftop, title: 'Maybe', startsAt: hoursFromNow(1) })
    const cantGo = await createPublishedEvent(other.headers, { ...rooftop, title: 'Can\'t Go', startsAt: hoursFromNow(1) })
    const invited = await createPublishedEvent(other.headers, { ...ended, title: 'Invited' })
    await createPublishedEvent(other.headers, { ...ended, title: 'Not mine' })
    await rsvp(viewer.headers, maybe.id, 'Maybe')
    await rsvp(viewer.headers, cantGo.id, 'Can\'t Go')
    await addInvitedGuest(invited.id, viewer.user.id)
    for (const { id } of [maybe, cantGo]) await sql`update events set starts_at = ${hoursFromNow(-10)} where id = ${id}`

    expect(await homeTab(viewer.headers, 'past')).toEqual([])
  })

  it('derives Past from the time, so an Event moves from Next Up to Past once it ends with no change stored', async () => {
    const viewer = await signUpUser()
    const event = await createPublishedEvent(viewer.headers, { ...rooftop, title: 'Rooftop drinks', startsAt: hoursFromNow(-5) })
    expect(await homeTab(viewer.headers, 'next-up')).toEqual(['Rooftop drinks'])
    expect(await homeTab(viewer.headers, 'past')).toEqual([])

    // An hour and a bit later, the 6 hours an Event with no end is taken to last have passed.
    await sql`update events set starts_at = starts_at - interval '61 minutes' where id = ${event.id}`

    expect(await homeTab(viewer.headers, 'next-up')).toEqual([])
    expect(await homeTab(viewer.headers, 'past')).toEqual(['Rooftop drinks'])
    expect((await viewEventPage(viewer.headers, event.id)).status).toBe('Published')
  })

  it('rejects a signed-out request', async () => {
    expect((await app.inject({ method: 'GET', url: '/home/past' })).statusCode).toBe(401)
  })
})
