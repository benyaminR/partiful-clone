import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { QUICK_CHIPS, eventPageSchema, eventSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

async function signUpUser() {
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `user-${randomUUID()}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  const session = sessionSchema.parse(answer.json())
  return { headers: { authorization: `Bearer ${session.accessToken}` } }
}

type AuthorizationHeaders = Record<string, string>

const wedding = {
  title: 'Ada & Grace\'s wedding',
  startsAt: '2027-06-12T16:00:00-04:00',
  timezone: 'America/New_York',
}

async function createEvent(headers: AuthorizationHeaders, payload: object) {
  const answer = await app.inject({ method: 'POST', url: '/events', headers, payload: { ...wedding, ...payload } })
  expect(answer.statusCode).toBe(201)
  return eventSchema.parse(answer.json())
}

const editEvent = (headers: AuthorizationHeaders, id: string, payload: object) =>
  app.inject({ method: 'PUT', url: `/events/${id}`, headers, payload: { ...wedding, ...payload } })

async function viewEventPage(headers: AuthorizationHeaders, id: string) {
  const answer = await app.inject({ method: 'GET', url: `/events/${id}`, headers })
  expect(answer.statusCode).toBe(200)
  return eventPageSchema.parse(answer.json())
}

describe('Custom Fields and Event Sections', () => {
  it('gives a new Event no Custom Fields and no Event Sections when the Host adds none', async () => {
    const host = await signUpUser()
    const event = await createEvent(host.headers, {})

    expect(await viewEventPage(host.headers, event.id)).toMatchObject({ customFields: [], sections: [] })
  })

  it('shows the Custom Fields the Host built, each with its icon and optional URL, in their order', async () => {
    const host = await signUpUser()
    const event = await createEvent(host.headers, {
      customFields: [
        { label: 'Black tie', icon: 'shirt' },
        { label: 'Our registry', icon: 'gift', url: 'https://example.com/registry' },
      ],
    })

    expect((await viewEventPage(host.headers, event.id)).customFields).toEqual([
      { label: 'Black tie', icon: 'shirt', url: null },
      { label: 'Our registry', icon: 'gift', url: 'https://example.com/registry' },
    ])
  })

  it('creates a preset Custom Field from each Quick Chip', async () => {
    const host = await signUpUser()
    const event = await createEvent(host.headers, { customFields: QUICK_CHIPS })

    expect((await viewEventPage(host.headers, event.id)).customFields).toEqual([
      { label: 'Link', icon: 'link', url: null },
      { label: 'Playlist', icon: 'music', url: null },
      { label: 'Registry', icon: 'gift', url: null },
      { label: 'Dress code', icon: 'shirt', url: null },
      { label: 'Food situation', icon: 'utensils', url: null },
    ])
  })

  it('shows the titled Event Sections the Host added, in their order', async () => {
    const host = await signUpUser()
    const event = await createEvent(host.headers, {
      sections: [{ title: 'Schedule', body: '4pm ceremony\n6pm dinner' }, { title: 'Parking', body: 'Street parking only' }],
    })

    expect((await viewEventPage(host.headers, event.id)).sections).toEqual([
      { title: 'Schedule', body: '4pm ceremony\n6pm dinner' },
      { title: 'Parking', body: 'Street parking only' },
    ])
  })

  it('shows Guests the same Custom Fields and Event Sections once the Event is Published', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createEvent(host.headers, {
      customFields: [{ label: 'Playlist', icon: 'music', url: 'https://example.com/mix' }],
      sections: [{ title: 'Schedule', body: '4pm ceremony' }],
    })
    await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers: host.headers })

    expect(await viewEventPage(guest.headers, event.id)).toMatchObject({
      customFields: [{ label: 'Playlist', icon: 'music', url: 'https://example.com/mix' }],
      sections: [{ title: 'Schedule', body: '4pm ceremony' }],
    })
  })

  it('lets the Host reorder, change and remove Custom Fields and Event Sections', async () => {
    const host = await signUpUser()
    const event = await createEvent(host.headers, {
      customFields: [{ label: 'Black tie', icon: 'shirt' }, { label: 'Tacos', icon: 'utensils' }],
      sections: [{ title: 'Schedule', body: '4pm' }, { title: 'Parking', body: 'Street' }, { title: 'FAQ', body: 'None yet' }],
    })

    const answer = await editEvent(host.headers, event.id, {
      customFields: [{ label: 'Tacos and churros', icon: 'utensils' }, { label: 'Black tie', icon: 'star', url: 'https://example.com/attire' }],
      sections: [{ title: 'Parking', body: 'Street' }, { title: 'Schedule', body: '4pm' }],
    })

    expect(answer.statusCode).toBe(200)
    expect(await viewEventPage(host.headers, event.id)).toMatchObject({
      customFields: [
        { label: 'Tacos and churros', icon: 'utensils', url: null },
        { label: 'Black tie', icon: 'star', url: 'https://example.com/attire' },
      ],
      sections: [{ title: 'Parking', body: 'Street' }, { title: 'Schedule', body: '4pm' }],
    })
  })

  it('clears the Custom Fields and Event Sections an edit leaves out', async () => {
    const host = await signUpUser()
    const event = await createEvent(host.headers, {
      customFields: [{ label: 'Black tie', icon: 'shirt' }],
      sections: [{ title: 'Schedule', body: '4pm' }],
    })

    await editEvent(host.headers, event.id, {})

    expect(await viewEventPage(host.headers, event.id)).toMatchObject({ customFields: [], sections: [] })
  })

  it('rejects an icon the icon picker does not offer', async () => {
    const host = await signUpUser()

    const answer = await app.inject({
      method: 'POST', url: '/events', headers: host.headers, payload: { ...wedding, customFields: [{ label: 'Parking', icon: 'rocket-ship' }] },
    })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Pick one of the icons' })
  })

  it('rejects a Custom Field URL that is not a web link', async () => {
    const host = await signUpUser()
    const event = await createEvent(host.headers, {})

    const answer = await editEvent(host.headers, event.id, { customFields: [{ label: 'Registry', icon: 'gift', url: 'javascript:alert(1)' }] })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Enter a link that starts with http:// or https://' })
  })

  it('rejects an Event Section without a title', async () => {
    const host = await signUpUser()

    const answer = await app.inject({
      method: 'POST', url: '/events', headers: host.headers, payload: { ...wedding, sections: [{ title: ' ', body: 'Street parking' }] },
    })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Give your section a title' })
  })

  it('forbids a User who is not a Host from changing the Custom Fields and Event Sections', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createEvent(host.headers, { customFields: [{ label: 'Black tie', icon: 'shirt' }] })
    await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers: host.headers })

    const answer = await editEvent(guest.headers, event.id, { customFields: [], sections: [{ title: 'Hijacked', body: '' }] })

    expect(answer.statusCode).toBe(403)
    expect(await viewEventPage(host.headers, event.id)).toMatchObject({ customFields: [{ label: 'Black tie', icon: 'shirt', url: null }], sections: [] })
  })
})
