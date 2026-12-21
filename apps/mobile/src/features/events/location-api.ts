import { apiErrorSchema, locationSuggestionsResponseSchema, type LocationSuggestion } from '@partiful-clone/shared'
import type { EventApiResult } from './event-api'

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

/** The Location Suggestions (from OpenStreetMap, through the API) for what the Host typed as the Event's location. */
export async function fetchLocationSuggestions(
  apiUrl: string, query: string, fetcher: typeof fetch,
): Promise<EventApiResult<{ suggestions: LocationSuggestion[] }>> {
  let answer: Response
  try {
    answer = await fetcher(`${apiUrl}/location-suggestions?${new URLSearchParams({ query })}`, { method: 'GET' })
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (!answer.ok) {
    const error = apiErrorSchema.safeParse(json)
    return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
  }
  const parsed = locationSuggestionsResponseSchema.safeParse(json)
  return parsed.success ? { isOk: true, suggestions: parsed.data.suggestions } : { isOk: false, message: UNEXPECTED }
}
