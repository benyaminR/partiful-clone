import { choosePoster, createEvent, fetchEvent, fetchHostingEvents, publishEvent, uploadCover } from './event-api'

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
  cover: null,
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

describe('choosePoster', () => {
  it('puts the Poster as the Event\'s Cover and gives the Event with it', async () => {
    const withPoster = { ...event, cover: { kind: 'Poster', posterId: 'holiday-snowfall' } }
    const api = respondWith(200, withPoster)

    await expect(choosePoster('http://api', event.id, 'holiday-snowfall', api.fetcher)).resolves.toEqual({ isOk: true, event: withPoster })
    expect(api.requests).toEqual([{ url: `http://api/events/${event.id}/cover`, method: 'PUT', body: { posterId: 'holiday-snowfall' } }])
  })
})

describe('uploadCover', () => {
  const withUpload = { ...event, cover: { kind: 'Upload', url: '/covers/0b1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10' } }
  const image = new Blob(['image-bytes'])
  const readFile = (async () => new Response(image)) as unknown as typeof fetch

  /** A fetch that answers `status` with `body` and records each upload's URL, method and Content-Type. */
  function answerUpload(status = 200, body: unknown = withUpload) {
    const uploads: { url: string, method?: string, contentType: string | null }[] = []
    const fetcher = (async (url: string, init: RequestInit = {}) => {
      uploads.push({ url, method: init.method, contentType: new Headers(init.headers).get('content-type') })
      return new Response(JSON.stringify(body), { status })
    }) as typeof fetch
    return { fetcher, uploads }
  }

  it('sends the picked image\'s bytes typed by its media type', async () => {
    const api = answerUpload()

    const result = await uploadCover('http://api', event.id, { uri: 'file:///cover.png', mimeType: 'image/png' }, api.fetcher, readFile)

    expect(result).toEqual({ isOk: true, event: withUpload })
    expect(api.uploads).toEqual([{ url: `http://api/events/${event.id}/cover/upload`, method: 'PUT', contentType: 'image/png' }])
  })

  it('types an image without a media type as JPEG', async () => {
    const api = answerUpload()

    await uploadCover('http://api', event.id, { uri: 'file:///cover' }, api.fetcher, readFile)

    expect(api.uploads[0]?.contentType).toBe('image/jpeg')
  })

  it('gives the API\'s message for an image it does not take', async () => {
    const api = answerUpload(415, { error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' })

    await expect(uploadCover('http://api', event.id, { uri: 'file:///cover.gif', mimeType: 'image/gif' }, api.fetcher, readFile))
      .resolves.toEqual({ isOk: false, message: 'Choose a JPEG, PNG, HEIC or WebP image' })
  })
})
