import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventSchema, homeEventsResponseSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

/**
 * Signs up a new User as `<emailName>@example.com` and gives the `Authorization` header that proves
 * them. Until profiles have names, the Host is shown by `emailName`.
 */
async function signUpUser(emailName = `user-${randomUUID()}`) {
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `${emailName}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, headers: { authorization: `Bearer ${session.accessToken}` } }
}

type AuthorizationHeaders = Record<string, string>

const birthday = {
  title: 'Ada\'s birthday',
  startsAt: '2027-01-15T19:00:00-05:00',
  endsAt: '2027-01-15T23:30:00-05:00',
  timezone: 'America/New_York',
  locationText: 'Ada\'s place, Brooklyn',
  description: 'Bring snacks',
}

const createEvent = (headers: AuthorizationHeaders, payload: object = birthday) =>
  app.inject({ method: 'POST', url: '/events', headers, payload })

const viewEvent = (headers: AuthorizationHeaders, id: string) => app.inject({ method: 'GET', url: `/events/${id}`, headers })

const publishEvent = (headers: AuthorizationHeaders, id: string) => app.inject({ method: 'POST', url: `/events/${id}/publish`, headers })

describe('POST /events', () => {
  it('creates a Draft Event hosted by the signed-in User', async () => {
    const emailName = `ada-${randomUUID()}`
    const host = await signUpUser(emailName)

    const answer = await createEvent(host.headers)

    expect(answer.statusCode).toBe(201)
    const event = eventSchema.parse(answer.json())
    expect(event).toEqual({
      id: event.id,
      status: 'Draft',
      title: 'Ada\'s birthday',
      startsAt: '2027-01-16T00:00:00.000Z',
      endsAt: '2027-01-16T04:30:00.000Z',
      timezone: 'America/New_York',
      locationText: 'Ada\'s place, Brooklyn',
      locationCoordinates: null,
      locationCity: null,
      description: 'Bring snacks',
      titleFont: 'Classic',
      theme: 'Midnight',
      effect: 'None',
      host: { id: host.user.id, displayName: emailName },
      viewerRole: 'Host',
      cover: null,
      capacity: null,
      waitlistEnabled: false,
      plusOneLimit: 0,
      requiresGuestApproval: false,
      visibility: 'Private',
      guestListDisplay: 'All Guests',
      isAddressHiddenUntilGoing: false,
      isDateTbd: false,
    })
  })

  it('creates an Event with no end, location or description', async () => {
    const host = await signUpUser()

    const answer = await createEvent(host.headers, { title: 'Picnic', startsAt: '2027-06-01T12:00:00Z', timezone: 'Europe/Berlin' })

    expect(answer.statusCode).toBe(201)
    expect(answer.json()).toMatchObject({ title: 'Picnic', endsAt: null, locationText: null, description: null })
  })

  it('rejects an Event without a title', async () => {
    const host = await signUpUser()

    const answer = await createEvent(host.headers, { ...birthday, title: '' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Give your Event a title' })
  })

  it('rejects an Event that ends before it starts', async () => {
    const host = await signUpUser()

    const answer = await createEvent(host.headers, { ...birthday, endsAt: '2027-01-15T18:00:00-05:00' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'The end must be after the start' })
  })

  it('rejects a signed-out request', async () => {
    const answer = await createEvent({})

    expect(answer.statusCode).toBe(401)
  })
})

describe('POST /events/:id/publish', () => {
  it('moves the Event Status from Draft to Published', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())

    const answer = await publishEvent(host.headers, id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ id, status: 'Published' })
    expect((await viewEvent(host.headers, id)).json()).toMatchObject({ status: 'Published' })
  })

  it('lets only the Host publish', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())

    const answer = await publishEvent(other.headers, id)

    expect(answer.statusCode).toBe(404)
    expect((await viewEvent(host.headers, id)).json()).toMatchObject({ status: 'Draft' })
  })

  it('rejects publishing an Event that is already Published', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())
    await publishEvent(host.headers, id)

    const answer = await publishEvent(host.headers, id)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'not_a_draft', message: 'Only a Draft can be published' })
  })
})

const editEvent = (headers: AuthorizationHeaders, id: string, payload: object) =>
  app.inject({ method: 'PUT', url: `/events/${id}`, headers, payload })

const editedBirthday = {
  title: 'Ada\'s 30th birthday',
  startsAt: '2027-01-15T20:00:00-05:00',
  timezone: 'America/New_York',
  locationText: 'The Roof, Brooklyn',
}

describe('PUT /events/:id', () => {
  it('lets the Host edit the Event\'s details, clearing the ones left out', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())
    await publishEvent(host.headers, id)

    const answer = await editEvent(host.headers, id, editedBirthday)

    expect(answer.statusCode).toBe(200)
    const expected = {
      id,
      status: 'Published',
      title: 'Ada\'s 30th birthday',
      startsAt: '2027-01-16T01:00:00.000Z',
      endsAt: null,
      locationText: 'The Roof, Brooklyn',
      description: null,
      viewerRole: 'Host',
    }
    expect(answer.json()).toMatchObject(expected)
    expect((await viewEvent(host.headers, id)).json()).toMatchObject(expected)
  })

  it('lets the Host edit a Draft without publishing it', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())

    const answer = await editEvent(host.headers, id, editedBirthday)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ status: 'Draft', title: 'Ada\'s 30th birthday' })
  })

  it('forbids a User who is not a Host from editing a Published Event', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())
    await publishEvent(host.headers, id)

    const answer = await editEvent(other.headers, id, editedBirthday)

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })
    expect((await viewEvent(host.headers, id)).json()).toMatchObject({ title: 'Ada\'s birthday' })
  })

  it('answers 404 to another User editing a Draft they cannot see', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())

    expect((await editEvent(other.headers, id, editedBirthday)).statusCode).toBe(404)
  })

  it('rejects an edit that removes the title', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())

    const answer = await editEvent(host.headers, id, { ...editedBirthday, title: ' ' })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Give your Event a title' })
  })

  it('rejects a signed-out request', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())

    expect((await editEvent({}, id, editedBirthday)).statusCode).toBe(401)
  })
})

describe('GET /events/:id', () => {
  it('shows a Draft to its Host', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())

    const answer = await viewEvent(host.headers, id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ id, status: 'Draft', title: 'Ada\'s birthday' })
  })

  it('hides a Draft from every other User', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())

    const answer = await viewEvent(other.headers, id)

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'event_not_found', message: 'This Event does not exist' })
  })

  it('shows a Published Event to any signed-in User', async () => {
    const emailName = `grace-${randomUUID()}`
    const host = await signUpUser(emailName)
    const other = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())
    await publishEvent(host.headers, id)

    const answer = await viewEvent(other.headers, id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ id, status: 'Published', host: { id: host.user.id, displayName: emailName } })
  })

  it('tells its Host that they are the Host', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())
    await publishEvent(host.headers, id)

    expect((await viewEvent(host.headers, id)).json()).toMatchObject({ viewerRole: 'Host' })
  })

  it('gives every other User no host role, so they see no host controls', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())
    await publishEvent(host.headers, id)

    expect((await viewEvent(other.headers, id)).json()).toMatchObject({ viewerRole: null })
  })

  it('rejects a signed-out request', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers)).json())
    await publishEvent(host.headers, id)

    expect((await viewEvent({}, id)).statusCode).toBe(401)
  })

  it('answers 404 for an id that is not an Event', async () => {
    const user = await signUpUser()

    expect((await viewEvent(user.headers, 'not-a-uuid')).statusCode).toBe(404)
    expect((await viewEvent(user.headers, randomUUID())).statusCode).toBe(404)
  })
})

describe('GET /home/hosting', () => {
  it('shows the Drafts and Published Events the signed-in User hosts, soonest first', async () => {
    const host = await signUpUser()
    const other = await signUpUser()
    const later = eventSchema.parse((await createEvent(host.headers, { ...birthday, title: 'Later', startsAt: '2027-03-01T19:00:00Z', endsAt: undefined })).json())
    const sooner = eventSchema.parse((await createEvent(host.headers, { ...birthday, title: 'Sooner', startsAt: '2027-02-01T19:00:00Z', endsAt: undefined })).json())
    await publishEvent(host.headers, later.id)
    await createEvent(other.headers, { ...birthday, title: 'Not hosted by me' })

    const answer = await app.inject({ method: 'GET', url: '/home/hosting', headers: host.headers })

    expect(answer.statusCode).toBe(200)
    const { events } = homeEventsResponseSchema.parse(answer.json())
    expect(events.map(({ title, status }) => ({ title, status }))).toEqual([
      { title: 'Sooner', status: 'Draft' },
      { title: 'Later', status: 'Published' },
    ])
    expect(events[0]?.id).toBe(sooner.id)
  })

  it('rejects a signed-out request', async () => {
    expect((await app.inject({ method: 'GET', url: '/home/hosting' })).statusCode).toBe(401)
  })
})

describe('Event styling: Title Font, Theme and Effect', () => {
  const styledBirthday = { ...birthday, titleFont: 'Fancy', theme: 'Aurora', effect: 'Confetti' }

  it('gives a new Event the Classic Title Font, the Midnight Theme and no Effect when the Host picks none', async () => {
    const host = await signUpUser()

    const answer = await createEvent(host.headers)

    expect(answer.json()).toMatchObject({ titleFont: 'Classic', theme: 'Midnight', effect: 'None' })
  })

  it('creates an Event in the Title Font, Theme and Effect its Host picks', async () => {
    const host = await signUpUser()

    const answer = await createEvent(host.headers, styledBirthday)

    expect(answer.statusCode).toBe(201)
    expect(answer.json()).toMatchObject({ titleFont: 'Fancy', theme: 'Aurora', effect: 'Confetti' })
  })

  it('shows Guests the same Title Font, Theme and Effect the Host picked', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers, styledBirthday)).json())
    await publishEvent(host.headers, id)

    const answer = await viewEvent(guest.headers, id)

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ titleFont: 'Fancy', theme: 'Aurora', effect: 'Confetti' })
  })

  it('lets the Host restyle the Event', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers, styledBirthday)).json())

    const answer = await editEvent(host.headers, id, { ...birthday, titleFont: 'Digital', theme: 'Stripes', effect: 'Snow' })

    expect(answer.statusCode).toBe(200)
    expect((await viewEvent(host.headers, id)).json()).toMatchObject({ titleFont: 'Digital', theme: 'Stripes', effect: 'Snow' })
  })

  it('rejects a Title Font, Theme or Effect that is not offered', async () => {
    const host = await signUpUser()

    const answers = await Promise.all([
      createEvent(host.headers, { ...birthday, titleFont: 'Comic Sans' }),
      createEvent(host.headers, { ...birthday, theme: 'Plaid' }),
      createEvent(host.headers, { ...birthday, effect: 'Fireworks' }),
    ])

    expect(answers.map((answer) => [answer.statusCode, answer.json()])).toEqual([
      [400, { error: 'invalid_request', message: 'Pick one of the Title Fonts' }],
      [400, { error: 'invalid_request', message: 'Pick one of the Themes' }],
      [400, { error: 'invalid_request', message: 'Pick one of the Effects' }],
    ])
  })
})
