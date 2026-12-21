import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { activityFeedSchema, eventPageSchema, eventSchema, homeEventsResponseSchema, notificationInboxSchema, sessionSchema, type GuestStatus } from '@partiful-clone/shared'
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

// Saturday, January 16 2027, 7:00 PM in New York.
const rooftop = {
  title: 'Rooftop drinks',
  startsAt: '2027-01-17T00:00:00.000Z',
  timezone: 'America/New_York',
  locationText: '1 Main St',
}

// Friday, January 22, 7:00 PM to 11:00 PM, and Saturday, January 23, 8:00 PM, in New York.
const friday = { startsAt: '2027-01-23T00:00:00.000Z', endsAt: '2027-01-23T04:00:00.000Z' }
const saturday = { startsAt: '2027-01-24T01:00:00.000Z' }

async function createDraftEvent(headers: AuthorizationHeaders) {
  return eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: rooftop })).json())
}

async function createPublishedEvent(headers: AuthorizationHeaders) {
  const event = await createDraftEvent(headers)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const saveDatePoll = (headers: AuthorizationHeaders, eventId: string, options: object[]) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/date-poll`, headers, payload: { options } })

const vote = (headers: AuthorizationHeaders, eventId: string, optionIds: string[]) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/date-poll/votes`, headers, payload: { optionIds } })

const pickWinner = (headers: AuthorizationHeaders, eventId: string, optionId: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/date-poll/winner`, headers, payload: { optionId } })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

const viewActivityFeed = async (headers: AuthorizationHeaders, eventId: string) =>
  activityFeedSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}/activity-feed`, headers })).json())

const readInbox = async (headers: AuthorizationHeaders) =>
  notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json())

async function signUpGuest(eventId: string, guestStatus: GuestStatus) {
  const guest = await signUpUser()
  await app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers: guest.headers, payload: { guestStatus } })
  return guest
}

/** A Published Event polling its Guests on Friday and Saturday, and the ids of those Date Poll Options. */
async function createPolledEvent(headers: AuthorizationHeaders) {
  const event = await createPublishedEvent(headers)
  await saveDatePoll(headers, event.id, [saturday, friday])
  const [fridayOption, saturdayOption] = (await viewEventPage(headers, event.id)).datePoll!.options
  return { event, fridayId: fridayOption!.id, saturdayId: saturdayOption!.id }
}

describe('Date Poll', () => {
  it('shows the Host\'s Date Poll Options, soonest first, and Date TBD until a winner is picked', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await saveDatePoll(host.headers, event.id, [saturday, friday])

    expect(answer.statusCode).toBe(200)
    const page = eventPageSchema.parse(answer.json())
    expect(page.isDateTbd).toBe(true)
    expect(page.datePoll).toMatchObject({
      options: [
        { startsAt: friday.startsAt, endsAt: friday.endsAt, voteCount: 0, viewerHasVoted: false },
        { startsAt: saturday.startsAt, endsAt: null, voteCount: 0, viewerHasVoted: false },
      ],
      winningOptionId: null,
    })
  })

  it('lets only the Event\'s Hosts poll the Guests', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    const answer = await saveDatePoll(guest.headers, event.id, [saturday, friday])

    expect(answer.statusCode).toBe(403)
    expect((await viewEventPage(host.headers, event.id)).datePoll).toBeNull()
  })

  it('rejects a Date Poll with fewer than two dates', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await saveDatePoll(host.headers, event.id, [friday])

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toMatchObject({ message: 'Add at least 2 dates to poll your guests' })
  })

  it('counts the votes of Guests on every Date Poll Option that works for them', async () => {
    const host = await signUpUser()
    const { event, fridayId, saturdayId } = await createPolledEvent(host.headers)
    const going = await signUpGuest(event.id, 'Going')
    const maybe = await signUpGuest(event.id, 'Maybe')

    expect((await vote(going.headers, event.id, [fridayId, saturdayId])).statusCode).toBe(200)
    await vote(maybe.headers, event.id, [saturdayId])

    expect((await viewEventPage(maybe.headers, event.id)).datePoll!.options).toMatchObject([
      { id: fridayId, voteCount: 1, viewerHasVoted: false },
      { id: saturdayId, voteCount: 2, viewerHasVoted: true },
    ])
  })

  it('replaces a Guest\'s earlier votes with their new ones', async () => {
    const host = await signUpUser()
    const { event, fridayId, saturdayId } = await createPolledEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    await vote(guest.headers, event.id, [fridayId, saturdayId])
    const answer = await vote(guest.headers, event.id, [fridayId])

    expect(eventPageSchema.parse(answer.json()).datePoll!.options).toMatchObject([
      { id: fridayId, voteCount: 1, viewerHasVoted: true },
      { id: saturdayId, voteCount: 0, viewerHasVoted: false },
    ])
  })

  it('rejects a vote on a date the Date Poll does not have', async () => {
    const host = await signUpUser()
    const { event } = await createPolledEvent(host.headers)
    const other = await createPolledEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    const answer = await vote(guest.headers, event.id, [other.fridayId])

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toMatchObject({ error: 'date_poll_option_not_found' })
  })

  it('rejects a vote on an Event that has a fixed date', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    const answer = await vote(guest.headers, event.id, [])

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toMatchObject({ error: 'no_date_poll' })
  })

  it('shows Date TBD on the Host\'s Home until a winner is picked', async () => {
    const host = await signUpUser()
    const { event, saturdayId } = await createPolledEvent(host.headers)
    const hosting = async () => homeEventsResponseSchema.parse((await app.inject({ method: 'GET', url: '/home/hosting', headers: host.headers })).json()).events

    expect(await hosting()).toMatchObject([{ id: event.id, isDateTbd: true }])
    await pickWinner(host.headers, event.id, saturdayId)
    expect(await hosting()).toMatchObject([{ id: event.id, isDateTbd: false }])
  })

  it('sets the Event\'s date to the Date Poll Option the Host picks', async () => {
    const host = await signUpUser()
    const { event, fridayId, saturdayId } = await createPolledEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')
    await vote(guest.headers, event.id, [fridayId])

    const answer = await pickWinner(host.headers, event.id, saturdayId)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json())).toMatchObject({ startsAt: saturday.startsAt, endsAt: null, isDateTbd: false })
    expect((await viewEventPage(guest.headers, event.id))).toMatchObject({
      startsAt: saturday.startsAt,
      endsAt: null,
      isDateTbd: false,
      datePoll: { winningOptionId: saturdayId, options: [{ id: fridayId, voteCount: 1, viewerHasVoted: true }, { id: saturdayId, voteCount: 0 }] },
    })
  })

  it('takes the picked Date Poll Option\'s end as the Event\'s end', async () => {
    const host = await signUpUser()
    const { event, fridayId } = await createPolledEvent(host.headers)

    await pickWinner(host.headers, event.id, fridayId)

    expect(await viewEventPage(host.headers, event.id)).toMatchObject({ startsAt: friday.startsAt, endsAt: friday.endsAt, isDateTbd: false })
  })

  it('lets only the Event\'s Hosts pick the winner', async () => {
    const host = await signUpUser()
    const { event, fridayId } = await createPolledEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    expect((await pickWinner(guest.headers, event.id, fridayId)).statusCode).toBe(403)
    expect((await viewEventPage(host.headers, event.id)).isDateTbd).toBe(true)
  })

  it('rejects a winner the Date Poll does not have', async () => {
    const host = await signUpUser()
    const { event } = await createPolledEvent(host.headers)
    const other = await createPolledEvent(host.headers)

    const answer = await pickWinner(host.headers, event.id, other.fridayId)

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toMatchObject({ error: 'date_poll_option_not_found' })
  })

  it('closes the Date Poll once the winner is picked', async () => {
    const host = await signUpUser()
    const { event, fridayId, saturdayId } = await createPolledEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')
    await pickWinner(host.headers, event.id, fridayId)

    for (const answer of [
      await vote(guest.headers, event.id, [saturdayId]),
      await pickWinner(host.headers, event.id, saturdayId),
      await saveDatePoll(host.headers, event.id, [saturday, { startsAt: '2027-01-25T01:00:00.000Z' }]),
    ]) {
      expect(answer.statusCode).toBe(409)
      expect(answer.json()).toMatchObject({ error: 'date_poll_closed' })
    }
    expect((await viewEventPage(host.headers, event.id)).datePoll!.winningOptionId).toBe(fridayId)
  })

  it('posts the date the Host picks to the Activity Feed', async () => {
    const host = await signUpUser()
    const { event, saturdayId } = await createPolledEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    await pickWinner(host.headers, event.id, saturdayId)

    const feed = await viewActivityFeed(guest.headers, event.id)
    expect(feed.datePollResultPosts).toMatchObject([{
      kind: 'Date Poll result',
      author: { id: host.user.id, displayName: host.displayName },
      startsAt: saturday.startsAt,
      endsAt: null,
      timezone: 'America/New_York',
    }])
    expect(feed.eventChangePosts).toEqual([])
  })

  it('notifies every Guest of the date the Host picks, but not the Host', async () => {
    const host = await signUpUser()
    const { event, saturdayId } = await createPolledEvent(host.headers)
    const going = await signUpGuest(event.id, 'Going')
    const cantGo = await signUpGuest(event.id, 'Can\'t Go')

    await pickWinner(host.headers, event.id, saturdayId)

    for (const { headers } of [going, cantGo]) {
      expect((await readInbox(headers)).notifications).toMatchObject([
        { kind: 'Date Poll result', eventId: event.id, text: 'Rooftop drinks is on Sat, Jan 23, 2027 · 8:00 PM EST' },
      ])
    }
    expect((await readInbox(host.headers)).notifications).toEqual([])
  })

  it('posts nothing when the Host picks the date of a Draft', async () => {
    const host = await signUpUser()
    const event = await createDraftEvent(host.headers)
    await saveDatePoll(host.headers, event.id, [saturday, friday])
    const [fridayOption] = (await viewEventPage(host.headers, event.id)).datePoll!.options

    await pickWinner(host.headers, event.id, fridayOption!.id)

    expect((await viewEventPage(host.headers, event.id)).isDateTbd).toBe(false)
    expect((await viewActivityFeed(host.headers, event.id)).datePollResultPosts).toEqual([])
  })

  it('lets the Host go back to a fixed date before picking a winner', async () => {
    const host = await signUpUser()
    const { event } = await createPolledEvent(host.headers)

    const answer = await app.inject({ method: 'DELETE', url: `/events/${event.id}/date-poll`, headers: host.headers })

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json())).toMatchObject({ isDateTbd: false, datePoll: null, startsAt: friday.startsAt })
  })

  it('keeps the Date Poll once the winner is picked, and lets only Hosts remove it', async () => {
    const host = await signUpUser()
    const { event, fridayId } = await createPolledEvent(host.headers)
    const guest = await signUpGuest(event.id, 'Going')

    expect((await app.inject({ method: 'DELETE', url: `/events/${event.id}/date-poll`, headers: guest.headers })).statusCode).toBe(403)
    await pickWinner(host.headers, event.id, fridayId)
    const answer = await app.inject({ method: 'DELETE', url: `/events/${event.id}/date-poll`, headers: host.headers })

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toMatchObject({ error: 'date_poll_closed' })
  })

  it('takes votes only once the Event is Published', async () => {
    const host = await signUpUser()
    const event = await createDraftEvent(host.headers)
    await saveDatePoll(host.headers, event.id, [saturday, friday])
    const [fridayOption] = (await viewEventPage(host.headers, event.id)).datePoll!.options

    const answer = await vote(host.headers, event.id, [fridayOption!.id])

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toMatchObject({ error: 'not_published' })
  })

  it('shows Date TBD on the Event Preview Page of a shared link', async () => {
    const host = await signUpUser()
    const { event } = await createPolledEvent(host.headers)

    const page = await app.inject({ method: 'GET', url: `/e/${event.id}` })

    expect(page.body).toContain('Date TBD')
    expect(page.body).not.toContain('Jan 22')
  })

  it('serves no Calendar File while the Event shows Date TBD, and one with the date the Host picks', async () => {
    const host = await signUpUser()
    const { event, fridayId } = await createPolledEvent(host.headers)

    expect((await app.inject({ method: 'GET', url: `/e/${event.id}/calendar.ics` })).statusCode).toBe(404)
    await pickWinner(host.headers, event.id, fridayId)
    const calendarFile = await app.inject({ method: 'GET', url: `/e/${event.id}/calendar.ics` })

    expect(calendarFile.statusCode).toBe(200)
    expect(calendarFile.body).toContain('DTSTART:20270123T000000Z')
  })
})
