import { createEvent, fetchEvent, fetchHostingEvents, publishEvent } from './event-api'

const event = {
  id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  status: 'Draft',
  title: 'Ada\'s birthday',
  startsAt: '2027-01-16T00:00:00.000Z',
  endsAt: null,
  timezone: 'America/New_York',
  locationText: 'Ada\'s place, Brooklyn',
  description: null,
  host: { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
}

/** A fetch that answers `status` with `body`, and records each request. */
function respondWith(status: number, body?: unknown) {
  const requests: { url: string, method: string, body: unknown }[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    requests.push({ url, method: init.method ?? 'GET', body: init.body === undefined ? undefined : JSON.parse(String(init.body)) })
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, requests }
}

const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

describe('createEvent', () => {
  it('posts the new Event and gives the Draft the API created', async () => {
    const api = respondWith(201, event)
    const request = { title: 'Ada\'s birthday', startsAt: '2027-01-16T00:00:00.000Z', timezone: 'America/New_York' }

    await expect(createEvent('http://api', request, api.fetcher)).resolves.toEqual({ isOk: true, event })
    expect(api.requests).toEqual([{ url: 'http://api/events', method: 'POST', body: request }])
  })

  it('gives the API\'s message for an invalid Event', async () => {
    const api = respondWith(400, { error: 'invalid_request', message: 'Give your Event a title' })

    await expect(createEvent('http://api', { title: '', startsAt: '2027-01-16T00:00:00.000Z', timezone: 'UTC' }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Give your Event a title' })
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(createEvent('http://api', { title: 'x', startsAt: '2027-01-16T00:00:00.000Z', timezone: 'UTC' }, failing))
      .resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('publishEvent', () => {
  it('posts to the Event\'s publish route and gives the Published Event', async () => {
    const api = respondWith(200, { ...event, status: 'Published' })

    await expect(publishEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, event: { ...event, status: 'Published' } })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/publish`, method: 'POST', body: undefined }])
  })
})

describe('fetchEvent', () => {
  it('gets the Event', async () => {
    const api = respondWith(200, event)

    await expect(fetchEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: true, event })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}`, method: 'GET', body: undefined }])
  })

  it('gives the API\'s message for an Event the User may not see', async () => {
    const api = respondWith(404, { error: 'event_not_found', message: 'This Event does not exist' })

    await expect(fetchEvent('http://api', event.id, api.fetcher)).resolves.toEqual({ isOk: false, message: 'This Event does not exist' })
  })

  it('treats a body that breaks the contract as a failure', async () => {
    await expect(fetchEvent('http://api', event.id, respondWith(200, { id: event.id }).fetcher))
      .resolves.toEqual({ isOk: false, message: 'Something went wrong. Try again.' })
  })
})

describe('fetchHostingEvents', () => {
  it('gets the Events the User hosts', async () => {
    const api = respondWith(200, { events: [event] })

    await expect(fetchHostingEvents('http://api', api.fetcher)).resolves.toEqual({ isOk: true, events: [event] })
    expect(api.requests).toEqual([{ url: 'http://api/home/hosting', method: 'GET', body: undefined }])
  })
})
