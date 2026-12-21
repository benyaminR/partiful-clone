import { fetchLocationSuggestions } from './location-api'

const suggestions = [{ label: 'Prospect Park, Brooklyn, New York, United States', latitude: 40.6602, longitude: -73.969, city: 'City of New York' }]

function respondWith(status: number, body: unknown) {
  const urls: string[] = []
  const fetcher = (async (url: string) => {
    urls.push(url)
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, urls }
}

describe('fetchLocationSuggestions', () => {
  it('asks the API for Location Suggestions matching what the Host typed', async () => {
    const api = respondWith(200, { suggestions })

    await expect(fetchLocationSuggestions('http://api', 'Prospect Park & Lake', api.fetcher)).resolves.toEqual({ isOk: true, suggestions })
    expect(api.urls).toEqual(['http://api/location-suggestions?query=Prospect+Park+%26+Lake'])
  })

  it('gives the API\'s message when location search is unavailable', async () => {
    const api = respondWith(502, { error: 'location_search_unavailable', message: 'Location suggestions are unavailable. Type the location instead.' })

    await expect(fetchLocationSuggestions('http://api', 'Prospect Park', api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Location suggestions are unavailable. Type the location instead.' })
  })

  it('gives a message when the server is unreachable', async () => {
    const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

    await expect(fetchLocationSuggestions('http://api', 'Prospect Park', failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})
