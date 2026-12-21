import type { LocationSuggestion } from '@partiful-clone/shared'
import { useEffect, useMemo, useState } from 'react'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { createDebouncedLocationSearch } from './debounced-location-search'
import { fetchLocationSuggestions } from './location-api'

/**
 * Location Suggestions for the location field, searched once the Host pauses typing. When the search
 * fails there are simply none: the Host's free text is the location.
 */
export function useLocationSuggestions() {
  const { authorizedFetch } = useSession()
  const [suggestions, setSuggestions] = useState<LocationSuggestion[]>([])
  const search = useMemo(() => createDebouncedLocationSearch({
    search: async (query) => {
      const result = await fetchLocationSuggestions(API_URL, query, authorizedFetch)
      return result.isOk ? result.suggestions : []
    },
    onSuggestions: setSuggestions,
  }), [authorizedFetch])

  useEffect(() => () => search.cancel(), [search])

  return {
    suggestions,
    /** The location field now holds `text`. */
    type: search.type,
    /** Hides the Location Suggestions, e.g. once the Host picked one. */
    clear: () => {
      search.cancel()
      setSuggestions([])
    },
  }
}
