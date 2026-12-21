import { fetchCities, fetchExploreCarousels } from './explore-api'

const city = { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', name: 'Hamm', latitude: 51.68, longitude: 7.81 }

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

describe('fetchCities', () => {
  it('gets the Cities to switch between', async () => {
    const api = respondWith(200, { cities: [city] })

    await expect(fetchCities('http://api', api.fetcher)).resolves.toEqual({ isOk: true, cities: [city] })
    expect(api.requests).toEqual([{ url: 'http://api/explore/cities', method: 'GET' }])
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(fetchCities('http://api', failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('fetchExploreCarousels', () => {
  const carousels = { city, collections: [], trending: [] }

  it('asks for the picked City', async () => {
    const api = respondWith(200, carousels)

    await expect(fetchExploreCarousels('http://api', { kind: 'city', cityId: city.id }, api.fetcher)).resolves.toEqual({ isOk: true, carousels })
    expect(api.requests).toEqual([{ url: `http://api/explore?cityId=${city.id}`, method: 'GET' }])
  })

  it('asks for the City nearest the device for Near me', async () => {
    const api = respondWith(200, carousels)

    await fetchExploreCarousels('http://api', { kind: 'near-me', latitude: 51.7, longitude: -7.8 }, api.fetcher)

    expect(api.requests).toEqual([{ url: 'http://api/explore?latitude=51.7&longitude=-7.8', method: 'GET' }])
  })

  it('gives the API\'s message when the City does not exist', async () => {
    const api = respondWith(404, { error: 'city_not_found', message: 'This City does not exist' })

    await expect(fetchExploreCarousels('http://api', { kind: 'city', cityId: city.id }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'This City does not exist' })
  })

  it('says something went wrong when the answer is not carousels', async () => {
    await expect(fetchExploreCarousels('http://api', { kind: 'city', cityId: city.id }, respondWith(200, { city: 1 }).fetcher))
      .resolves.toEqual({ isOk: false, message: 'Something went wrong. Try again.' })
  })
})
