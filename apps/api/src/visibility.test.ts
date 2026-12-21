import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventPageSchema, eventSchema, guestListSchema, homeEventsResponseSchema, sessionSchema } from '@partiful-clone/shared'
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

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

async function createEvent(headers: AuthorizationHeaders, details: object = {}) {
  const answer = await app.inject({ method: 'POST', url: '/events', headers, payload: { ...rooftop, ...details } })
  expect(answer.statusCode).toBe(201)
  return eventSchema.parse(answer.json())
}

async function createPublishedEvent(headers: AuthorizationHeaders, details: object = {}) {
  const event = await createEvent(headers, details)
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const setDisplayAndPrivacy = (headers: AuthorizationHeaders, eventId: string, payload: object) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/display-and-privacy`, headers, payload })

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const viewGuestList = async (headers: AuthorizationHeaders, eventId: string) => {
  const answer = await app.inject({ method: 'GET', url: `/events/${eventId}/guests`, headers })
  expect(answer.statusCode).toBe(200)
  return guestListSchema.parse(answer.json()).guests
}

/** A Published Event with one Going, one Maybe and one Can't Go Guest, its Guest List shown as `guestListDisplay`. */
async function eventWithGuests(guestListDisplay: string) {
  const host = await signUpUser()
  const event = await createPublishedEvent(host.headers)
  expect((await setDisplayAndPrivacy(host.headers, event.id, { visibility: 'Private', guestListDisplay, isAddressHiddenUntilGoing: false })).statusCode).toBe(200)
  const going = await signUpUser()
  const maybe = await signUpUser()
  const cantGo = await signUpUser()
  await rsvp(going.headers, event.id, 'Going')
  await rsvp(maybe.headers, event.id, 'Maybe')
  await rsvp(cantGo.headers, event.id, 'Can\'t Go')
  return { host, event, going, maybe, cantGo }
}

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

describe('Visibility and Guest List Display settings', () => {
  it('makes a new Event Private, shows its Guest List to All Guests and its address to everyone', async () => {
    const host = await signUpUser()

    expect(await createEvent(host.headers)).toMatchObject({
      visibility: 'Private', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false,
    })
  })

  it('keeps the Visibility, Guest List Display and hidden address the Host sets', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await setDisplayAndPrivacy(host.headers, event.id, {
      visibility: 'Public', guestListDisplay: 'Going only', isAddressHiddenUntilGoing: true,
    })

    expect(answer.statusCode).toBe(200)
    expect(await viewEventPage(host.headers, event.id)).toMatchObject({
      visibility: 'Public', guestListDisplay: 'Going only', isAddressHiddenUntilGoing: true,
    })
  })

  it('lets only the Event\'s Hosts change its Visibility and Guest List Display', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await setDisplayAndPrivacy(guest.headers, event.id, {
      visibility: 'Public', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false,
    })

    expect(answer.statusCode).toBe(403)
    expect(await viewEventPage(host.headers, event.id)).toMatchObject({ visibility: 'Private' })
  })

  it('turns away a Visibility that is neither Private nor Public', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await setDisplayAndPrivacy(host.headers, event.id, {
      visibility: 'Secret', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: false,
    })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Choose Private or Public' })
  })
})

describe('Guest List Display', () => {
  it('shows every Guest to the Guests when the Guest List is shown to All Guests', async () => {
    const { event, going, maybe, cantGo } = await eventWithGuests('All Guests')

    expect(await viewGuestList(maybe.headers, event.id)).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: going.user.id, guestStatus: 'Going' }),
      expect.objectContaining({ id: maybe.user.id, guestStatus: 'Maybe' }),
      expect.objectContaining({ id: cantGo.user.id, guestStatus: 'Can\'t Go' }),
    ]))
    expect(await viewGuestList(maybe.headers, event.id)).toHaveLength(3)
  })

  it('shows only the Going Guests to the Guests when the Guest List is Going only', async () => {
    const { event, going, maybe } = await eventWithGuests('Going only')

    expect(await viewGuestList(maybe.headers, event.id)).toEqual([expect.objectContaining({ id: going.user.id, guestStatus: 'Going' })])
  })

  it('shows no Guest to the Guests when the Guest List is Hosts only', async () => {
    const { event, going } = await eventWithGuests('Hosts only')

    expect(await viewGuestList(going.headers, event.id)).toEqual([])
  })

  it('shows every Guest to the Host whatever the Guest List Display', async () => {
    for (const guestListDisplay of ['Going only', 'Hosts only']) {
      const { host, event } = await eventWithGuests(guestListDisplay)

      expect(await viewGuestList(host.headers, event.id)).toHaveLength(3)
    }
  })

  it('stacks only the avatars of the Guests the viewer may see in the Guest List Preview', async () => {
    const goingOnly = await eventWithGuests('Going only')
    const hostsOnly = await eventWithGuests('Hosts only')

    expect((await viewEventPage(goingOnly.maybe.headers, goingOnly.event.id)).guestListPreview.guests.map(({ id }) => id)).toEqual([goingOnly.going.user.id])
    expect((await viewEventPage(hostsOnly.going.headers, hostsOnly.event.id)).guestListPreview.guests).toEqual([])
    expect((await viewEventPage(hostsOnly.host.headers, hostsOnly.event.id)).guestListPreview.guests).toHaveLength(2)
  })
})

describe('Hide address until Going', () => {
  const hollowayRooftop = {
    locationText: 'Holloway Rooftop, 225 Bedford Ave, Brooklyn',
    locationCoordinates: { latitude: 40.7172, longitude: -73.9566 },
    locationCity: 'Brooklyn',
  }

  /** A Published Event at the Holloway Rooftop whose address is hidden until Going. */
  async function eventWithHiddenAddress(location: object = hollowayRooftop) {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, location)
    expect((await setDisplayAndPrivacy(host.headers, event.id, { visibility: 'Private', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: true })).statusCode).toBe(200)
    return { host, event }
  }

  it('shows only the city to a viewer who is not Going', async () => {
    const { event } = await eventWithHiddenAddress()
    const viewer = await signUpUser()
    const maybe = await signUpUser()
    await rsvp(maybe.headers, event.id, 'Maybe')

    for (const { headers } of [viewer, maybe]) {
      expect(await viewEventPage(headers, event.id)).toMatchObject({ locationText: 'Brooklyn', locationCoordinates: null, locationCity: 'Brooklyn' })
    }
  })

  it('shows the whole address to Going Guests and the Host', async () => {
    const { host, event } = await eventWithHiddenAddress()
    const going = await signUpUser()
    await rsvp(going.headers, event.id, 'Going')

    for (const { headers } of [host, going]) {
      expect(await viewEventPage(headers, event.id)).toMatchObject({
        locationText: 'Holloway Rooftop, 225 Bedford Ave, Brooklyn', locationCoordinates: { latitude: 40.7172, longitude: -73.9566 },
      })
    }
  })

  it('answers an RSVP with the address the Guest Status it sets allows', async () => {
    const { event } = await eventWithHiddenAddress()
    const guest = await signUpUser()

    const going = eventPageSchema.parse((await rsvp(guest.headers, event.id, 'Going')).json())
    expect(going).toMatchObject({ locationText: 'Holloway Rooftop, 225 Bedford Ave, Brooklyn', locationCoordinates: { latitude: 40.7172, longitude: -73.9566 } })

    const cantGo = eventPageSchema.parse((await rsvp(guest.headers, event.id, 'Can\'t Go')).json())
    expect(cantGo).toMatchObject({ locationText: 'Brooklyn', locationCoordinates: null })
  })

  it('shows no location to a viewer who is not Going when the Host typed it as free text', async () => {
    const { event } = await eventWithHiddenAddress({ locationText: 'My place' })
    const viewer = await signUpUser()

    expect(await viewEventPage(viewer.headers, event.id)).toMatchObject({ locationText: null, locationCoordinates: null })
  })

  it('shows only the city on a Maybe Guest\'s Next Up tab', async () => {
    const { event } = await eventWithHiddenAddress()
    const maybe = await signUpUser()
    await rsvp(maybe.headers, event.id, 'Maybe')

    const nextUp = homeEventsResponseSchema.parse((await app.inject({ method: 'GET', url: '/home/next-up', headers: maybe.headers })).json()).events

    expect(nextUp).toEqual([expect.objectContaining({ id: event.id, locationText: 'Brooklyn', locationCoordinates: null })])
  })

  it('shows only the city on the Event Preview Page', async () => {
    const { event } = await eventWithHiddenAddress()

    const page = (await app.inject({ method: 'GET', url: `/e/${event.id}` })).body

    expect(page).toContain('Brooklyn')
    expect(page).not.toContain('225 Bedford Ave')
  })

  it('shows the whole address to everyone while the Host does not hide it', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers, hollowayRooftop)
    const viewer = await signUpUser()

    expect(await viewEventPage(viewer.headers, event.id)).toMatchObject({ locationText: 'Holloway Rooftop, 225 Bedford Ave, Brooklyn' })
  })
})

describe('Private Events', () => {
  const HOME_TABS = ['/home/hosting', '/home/next-up', '/home/invites', '/home/past']

  it('never lists a Private Event on any Home tab of a User who is not its Guest, even after they opened its link', async () => {
    const host = await signUpUser()
    const upcoming = await createPublishedEvent(host.headers)
    const past = await createPublishedEvent(host.headers, { startsAt: '2020-01-15T19:00:00-05:00' })
    const viewer = await signUpUser()
    await viewEventPage(viewer.headers, upcoming.id)
    await viewEventPage(viewer.headers, past.id)

    for (const url of HOME_TABS) {
      const listed = homeEventsResponseSchema.parse((await app.inject({ method: 'GET', url, headers: viewer.headers })).json()).events

      expect(listed.map(({ id }) => id)).not.toContain(upcoming.id)
      expect(listed.map(({ id }) => id)).not.toContain(past.id)
    }
  })

  it('lists a Private Event on its Going Guest\'s Next Up tab', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const going = await signUpUser()
    await rsvp(going.headers, event.id, 'Going')

    const nextUp = homeEventsResponseSchema.parse((await app.inject({ method: 'GET', url: '/home/next-up', headers: going.headers })).json()).events

    expect(nextUp).toEqual([expect.objectContaining({ id: event.id, visibility: 'Private' })])
  })
})
