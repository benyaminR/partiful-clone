import type { LocationSuggestion } from '@partiful-clone/shared'

/** Finds Location Suggestions for what a Host typed as an Event's location. */
export interface LocationSearch {
  /** The Location Suggestions for `query`, best match first. Throws `LocationSearchUnavailable` when the search fails. */
  suggest(query: string): Promise<LocationSuggestion[]>
}

export class LocationSearchUnavailable extends Error {}

export interface NominatimSettings {
  /** Nominatim's search endpoint, e.g. `https://nominatim.openstreetmap.org/search`. */
  searchUrl: string
  /** Identifies the app, as Nominatim's usage policy requires. */
  userAgent: string
}

/** How many Location Suggestions one query answers. */
const SUGGESTION_LIMIT = 5
/** Nominatim's usage policy allows at most one request per second. */
const REQUEST_INTERVAL_MS = 1000
/** How many answered queries are kept; the oldest is forgotten first. */
const ANSWERED_LIMIT = 500

/**
 * Location Suggestions from OpenStreetMap's Nominatim, as its usage policy asks: at most one request
 * per `requestIntervalMs` (later ones wait their turn), and answers are kept, so a query asked again
 * (by any Host) does not reach Nominatim twice.
 */
export function createNominatimLocationSearch(
  settings: NominatimSettings,
  { fetcher = fetch, requestIntervalMs = REQUEST_INTERVAL_MS }: { fetcher?: typeof fetch, requestIntervalMs?: number } = {},
): LocationSearch {
  const answered = new Map<string, LocationSuggestion[]>()
  /** The earliest time the next request to Nominatim may start. */
  let nextRequestAt = 0

  async function waitForTurn() {
    const now = Date.now()
    const startAt = Math.max(now, nextRequestAt)
    nextRequestAt = startAt + requestIntervalMs
    if (startAt > now) await new Promise((resolve) => setTimeout(resolve, startAt - now))
  }

  async function ask(query: string): Promise<NominatimMatch[]> {
    const url = new URL(settings.searchUrl)
    url.search = new URLSearchParams({ q: query, format: 'jsonv2', addressdetails: '1', limit: String(SUGGESTION_LIMIT) }).toString()
    await waitForTurn()
    try {
      const answer = await fetcher(url, { headers: { 'user-agent': settings.userAgent, accept: 'application/json' } })
      if (!answer.ok) throw new LocationSearchUnavailable(`Nominatim answered ${answer.status}`)
      return await answer.json() as NominatimMatch[]
    } catch (error) {
      throw error instanceof LocationSearchUnavailable ? error : new LocationSearchUnavailable('Nominatim is unreachable', { cause: error })
    }
  }

  return {
    async suggest(query) {
      const key = query.toLowerCase()
      const known = answered.get(key)
      if (known !== undefined) return known

      const suggestions = (await ask(query)).map((match) => ({
        label: match.display_name,
        latitude: Number(match.lat),
        longitude: Number(match.lon),
        city: match.address?.city ?? match.address?.town ?? match.address?.village ?? null,
      }))
      answered.set(key, suggestions)
      const [oldest] = answered.keys()
      if (answered.size > ANSWERED_LIMIT && oldest !== undefined) answered.delete(oldest)
      return suggestions
    },
  }
}

/** The fields of a Nominatim `jsonv2` search result the app uses. Coordinates arrive as strings. */
interface NominatimMatch {
  display_name: string
  lat: string
  lon: string
  /** Present because the search asks for `addressdetails`. A place names the city, town or village it lies in, if any. */
  address?: { city?: string, town?: string, village?: string }
}
