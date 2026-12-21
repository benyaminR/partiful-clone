import { randomUUID } from 'node:crypto'
import { afterAll, beforeEach, describe, expect, inject, it } from 'vitest'
import { eventSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { readConfig } from './config.ts'
import { createDatabase } from './database.ts'
import { createNominatimLocationSearch } from './location-search.ts'

/** What a fake Nominatim was asked, and the answer it gives. */
let nominatimRequests: { url: URL, headers: Headers }[] = []
let nominatimAnswer: () => Response

const fakeNominatim: typeof fetch = async (input, init) => {
  nominatimRequests.push({ url: new URL(String(input)), headers: new Headers(init?.headers) })
  return nominatimAnswer()
}

const NOMINATIM_PROSPECT_PARK = [
  {
    place_id: 1, lat: '40.6602', lon: '-73.9690', display_name: 'Prospect Park, Brooklyn, New York, United States', type: 'park',
    address: { park: 'Prospect Park', borough: 'Brooklyn', city: 'City of New York', state: 'New York', country: 'United States' },
  },
  {
    place_id: 2, lat: '40.6505', lon: '-73.9496', display_name: 'Prospect Park South, Brooklyn, New York, United States', type: 'suburb',
    address: { suburb: 'Prospect Park South', state: 'New York', country: 'United States' },
  },
]

const NOMINATIM_HAMM_TOWN_HALL = [{
  place_id: 3, lat: '51.6806', lon: '7.8150', display_name: 'Rathaus, Hamm, Nordrhein-Westfalen, Deutschland', type: 'townhall',
  address: { amenity: 'Rathaus', town: 'Hamm', state: 'Nordrhein-Westfalen', country: 'Deutschland' },
}]

const nominatim = readConfig().nominatim
const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql, locationSearch: createNominatimLocationSearch(nominatim, { fetcher: fakeNominatim, requestIntervalMs: 0 }) })

beforeEach(() => {
  nominatimRequests = []
  nominatimAnswer = () => Response.json(NOMINATIM_PROSPECT_PARK)
})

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

const suggestLocations = (headers: AuthorizationHeaders, query: string) =>
  app.inject({ method: 'GET', url: '/location-suggestions', query: { query }, headers })

describe('GET /location-suggestions', () => {
  it('answers Nominatim\'s matches for what the Host typed as Location Suggestions', async () => {
    const host = await signUpUser()

    const answer = await suggestLocations(host.headers, 'Prospect Park')

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toEqual({
      suggestions: [
        { label: 'Prospect Park, Brooklyn, New York, United States', latitude: 40.6602, longitude: -73.969, city: 'City of New York' },
        { label: 'Prospect Park South, Brooklyn, New York, United States', latitude: 40.6505, longitude: -73.9496, city: null },
      ],
    })
  })

  it('takes a Location Suggestion\'s city from the town or village when Nominatim names no city', async () => {
    const host = await signUpUser()
    nominatimAnswer = () => Response.json(NOMINATIM_HAMM_TOWN_HALL)

    const answer = await suggestLocations(host.headers, `Rathaus Hamm ${randomUUID()}`)

    expect(answer.json()).toEqual({
      suggestions: [{ label: 'Rathaus, Hamm, Nordrhein-Westfalen, Deutschland', latitude: 51.6806, longitude: 7.815, city: 'Hamm' }],
    })
  })

  it('asks Nominatim\'s search with the query, as JSON, identified by the app\'s User-Agent', async () => {
    const host = await signUpUser()

    await suggestLocations(host.headers, `Prospect Park ${randomUUID()}`)

    expect(nominatimRequests).toHaveLength(1)
    const [{ url, headers }] = nominatimRequests as [typeof nominatimRequests[number]]
    expect(`${url.origin}${url.pathname}`).toBe('https://nominatim.openstreetmap.org/search')
    expect(url.searchParams.get('q')).toMatch(/^Prospect Park /)
    expect(url.searchParams.get('format')).toBe('jsonv2')
    expect(url.searchParams.get('addressdetails')).toBe('1')
    expect(headers.get('user-agent')).toBe(nominatim.userAgent)
    expect(nominatim.userAgent).toMatch(/^partiful-clone\/\S+ \(.+\)$/)
  })

  it('asks Nominatim only once for a query it has already answered', async () => {
    const host = await signUpUser()
    const query = `Prospect Park ${randomUUID()}`

    await suggestLocations(host.headers, query)
    const again = await suggestLocations(host.headers, query)

    expect(again.json()).toMatchObject({ suggestions: [{ label: 'Prospect Park, Brooklyn, New York, United States' }, {}] })
    expect(nominatimRequests).toHaveLength(1)
  })

  it('rejects a query shorter than three characters without asking Nominatim', async () => {
    const host = await signUpUser()

    const answer = await suggestLocations(host.headers, 'Pr')

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Type at least 3 characters' })
    expect(nominatimRequests).toHaveLength(0)
  })

  it('answers 502 when Nominatim fails, so the Host falls back to free text', async () => {
    const host = await signUpUser()
    nominatimAnswer = () => new Response('Too many requests', { status: 429 })

    const answer = await suggestLocations(host.headers, `Prospect Park ${randomUUID()}`)

    expect(answer.statusCode).toBe(502)
    expect(answer.json()).toEqual({ error: 'location_search_unavailable', message: 'Location suggestions are unavailable. Type the location instead.' })
  })

  it('waits its turn so Nominatim gets at most one request per interval', async () => {
    const startedAt: number[] = []
    const search = createNominatimLocationSearch(nominatim, {
      fetcher: async () => { startedAt.push(Date.now()); return Response.json(NOMINATIM_PROSPECT_PARK) },
      requestIntervalMs: 200,
    })

    await Promise.all([search.suggest('Prospect Park'), search.suggest('Prospect Park South')])

    expect(startedAt).toHaveLength(2)
    expect(startedAt[1]! - startedAt[0]!).toBeGreaterThanOrEqual(190)
  })

  it('rejects a signed-out request', async () => {
    expect((await suggestLocations({}, 'Prospect Park')).statusCode).toBe(401)
    expect(nominatimRequests).toHaveLength(0)
  })
})

const picnic = { title: 'Picnic', startsAt: '2027-06-01T12:00:00-04:00', timezone: 'America/New_York' }
const prospectPark = { locationText: 'Prospect Park, Brooklyn, New York, United States', locationCoordinates: { latitude: 40.6602, longitude: -73.969 } }

const createEvent = (headers: AuthorizationHeaders, payload: object) => app.inject({ method: 'POST', url: '/events', headers, payload })

describe('Event location', () => {
  it('stores the coordinates of the Location Suggestion the Host picked', async () => {
    const host = await signUpUser()

    const answer = await createEvent(host.headers, { ...picnic, ...prospectPark })

    expect(answer.statusCode).toBe(201)
    const { id } = eventSchema.parse(answer.json())
    const viewed = await app.inject({ method: 'GET', url: `/events/${id}`, headers: host.headers })
    expect(viewed.json()).toMatchObject(prospectPark)
  })

  it('saves a free-text location without coordinates', async () => {
    const host = await signUpUser()

    const answer = await createEvent(host.headers, { ...picnic, locationText: 'The big oak tree' })

    expect(answer.statusCode).toBe(201)
    expect(answer.json()).toMatchObject({ locationText: 'The big oak tree', locationCoordinates: null })
  })

  it('clears the coordinates when the Host edits the location to free text', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers, { ...picnic, ...prospectPark })).json())

    const answer = await app.inject({ method: 'PUT', url: `/events/${id}`, headers: host.headers, payload: { ...picnic, locationText: 'The big oak tree' } })

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toMatchObject({ locationText: 'The big oak tree', locationCoordinates: null })
  })

  it('moves the coordinates when the Host picks another Location Suggestion', async () => {
    const host = await signUpUser()
    const { id } = eventSchema.parse((await createEvent(host.headers, { ...picnic, locationText: 'The big oak tree' })).json())

    const answer = await app.inject({ method: 'PUT', url: `/events/${id}`, headers: host.headers, payload: { ...picnic, ...prospectPark } })

    expect(answer.json()).toMatchObject(prospectPark)
  })

  it('rejects coordinates without a location', async () => {
    const host = await signUpUser()

    const answer = await createEvent(host.headers, { ...picnic, locationCoordinates: prospectPark.locationCoordinates })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Coordinates need a location' })
  })
})
