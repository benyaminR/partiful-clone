import type { LocationSuggestion } from '@partiful-clone/shared'

/** Finds Location Suggestions for what a Host typed as an Event's location. */
export interface LocationSearch {
  /** The places matching `query`, best match first. Throws `LocationSearchUnavailable` when the search fails. */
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

/**
 * Location Suggestions from OpenStreetMap's Nominatim. Answers are kept for the life of the process,
 * so a query asked again (by any Host) does not reach Nominatim twice, as its usage policy asks.
 */
export function createNominatimLocationSearch(settings: NominatimSettings, fetcher: typeof fetch = fetch): LocationSearch {
  const answered = new Map<string, LocationSuggestion[]>()

  return {
    async suggest(query) {
      const key = query.toLowerCase()
      const known = answered.get(key)
      if (known !== undefined) return known

      const url = new URL(settings.searchUrl)
      url.search = new URLSearchParams({ q: query, format: 'jsonv2', limit: String(SUGGESTION_LIMIT) }).toString()
      let places: NominatimPlace[]
      try {
        const answer = await fetcher(url, { headers: { 'user-agent': settings.userAgent, accept: 'application/json' } })
        if (!answer.ok) throw new LocationSearchUnavailable(`Nominatim answered ${answer.status}`)
        places = await answer.json() as NominatimPlace[]
      } catch (error) {
        throw error instanceof LocationSearchUnavailable ? error : new LocationSearchUnavailable('Nominatim is unreachable', { cause: error })
      }

      const suggestions = places.map((place) => ({ label: place.display_name, latitude: Number(place.lat), longitude: Number(place.lon) }))
      answered.set(key, suggestions)
      return suggestions
    },
  }
}

/** The fields of a Nominatim `jsonv2` search result the app uses. Coordinates arrive as strings. */
interface NominatimPlace {
  display_name: string
  lat: string
  lon: string
}
