import { fetchCalendar, fetchEventsOnDay } from './calendar-api'

/** A fetch that answers `status` with `body`, and records each request. */
function respondWith(status: number, body?: unknown) {
  const requests: { url: string, method: string }[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    requests.push({ url, method: init.method ?? 'GET' })
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, requests }
}

const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

describe('fetchCalendar', () => {
  it('asks for the viewer\'s Events in the range', async () => {
    const api = respondWith(200, { entries: [] })

    await expect(fetchCalendar('http://api', '2026-12-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z', api.fetcher)).resolves.toEqual({ isOk: true, entries: [] })
    expect(api.requests).toEqual([{
      url: 'http://api/calendar?from=2026-12-01T00%3A00%3A00.000Z&to=2027-01-01T00%3A00%3A00.000Z', method: 'GET',
    }])
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(fetchCalendar('http://api', '2026-12-01T00:00:00.000Z', '2027-01-01T00:00:00.000Z', failing))
      .resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('fetchEventsOnDay', () => {
  it('asks for the Public Events of the City on the day', async () => {
    const api = respondWith(200, { events: [] })

    await expect(fetchEventsOnDay('http://api', '2026-12-31', 'city-1', api.fetcher)).resolves.toEqual({ isOk: true, events: [] })
    expect(api.requests).toEqual([{ url: 'http://api/calendar/day?date=2026-12-31&cityId=city-1', method: 'GET' }])
  })

  it('gives the API\'s message when it refuses', async () => {
    const api = respondWith(404, { error: 'city_not_found', message: 'This City does not exist' })

    await expect(fetchEventsOnDay('http://api', '2026-12-31', 'city-1', api.fetcher)).resolves.toEqual({ isOk: false, message: 'This City does not exist' })
  })
})
