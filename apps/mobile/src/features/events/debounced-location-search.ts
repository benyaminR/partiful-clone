import { LOCATION_SEARCH_MIN_LENGTH, type LocationSuggestion } from '@partiful-clone/shared'

/** How long the Host must pause typing before the editor asks for Location Suggestions. */
export const LOCATION_SEARCH_DELAY_MS = 400

/** Searches for Location Suggestions as the Host types, once per pause, and shows only the latest query's answer. */
export interface DebouncedLocationSearch {
  /** The location field now holds `text`. */
  type(text: string): void
  /** Stops a pending search and drops every answer still to come. */
  cancel(): void
}

export function createDebouncedLocationSearch({ search, onSuggestions }: {
  search(query: string): Promise<LocationSuggestion[]>
  onSuggestions(suggestions: LocationSuggestion[]): void
}): DebouncedLocationSearch {
  let timer: ReturnType<typeof setTimeout> | undefined
  /** Counts the texts typed, so an answer to an older one is dropped. */
  let latest = 0

  function cancel() {
    clearTimeout(timer)
    latest += 1
  }

  return {
    type(text) {
      cancel()
      const query = text.trim()
      if (query.length < LOCATION_SEARCH_MIN_LENGTH) return onSuggestions([])

      const typed = latest
      timer = setTimeout(async () => {
        const suggestions = await search(query)
        if (typed === latest) onSuggestions(suggestions)
      }, LOCATION_SEARCH_DELAY_MS)
    },
    cancel,
  }
}
