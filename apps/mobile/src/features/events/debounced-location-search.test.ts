import type { LocationSuggestion } from '@partiful-clone/shared'
import { LOCATION_SEARCH_DELAY_MS, createDebouncedLocationSearch } from './debounced-location-search'

const prospectPark: LocationSuggestion = { label: 'Prospect Park, Brooklyn', latitude: 40.6602, longitude: -73.969, city: 'City of New York' }

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

/** A debounced search over a fake that records each query and answers it with `answer`. */
function searchWith(answer: (query: string) => Promise<LocationSuggestion[]> = async () => [prospectPark]) {
  const queries: string[] = []
  const shown: LocationSuggestion[][] = []
  const search = createDebouncedLocationSearch({
    search: (query) => { queries.push(query); return answer(query) },
    onSuggestions: (suggestions) => shown.push(suggestions),
  })
  return { search, queries, shown }
}

describe('createDebouncedLocationSearch', () => {
  it('waits for a pause in typing before it searches', async () => {
    expect(LOCATION_SEARCH_DELAY_MS).toBe(400)
    const { search, queries, shown } = searchWith()

    search.type('Pros')
    jest.advanceTimersByTime(399)
    expect(queries).toEqual([])

    await jest.advanceTimersByTimeAsync(1)
    expect(queries).toEqual(['Pros'])
    expect(shown).toEqual([[prospectPark]])
  })

  it('searches once, for the latest text, while the Host keeps typing', async () => {
    const { search, queries } = searchWith()

    search.type('Pro')
    jest.advanceTimersByTime(200)
    search.type('Prosp')
    jest.advanceTimersByTime(200)
    search.type('Prospect')
    await jest.advanceTimersByTimeAsync(400)

    expect(queries).toEqual(['Prospect'])
  })

  it('clears the Location Suggestions without searching below three characters', async () => {
    const { search, queries, shown } = searchWith()

    search.type(' Pr ')
    await jest.advanceTimersByTimeAsync(400)

    expect(queries).toEqual([])
    expect(shown).toEqual([[]])
  })

  it('drops the answer to an older query that arrives after the Host typed on', async () => {
    const answers: Record<string, (suggestions: LocationSuggestion[]) => void> = {}
    const { search, shown } = searchWith((query) => new Promise((resolve) => { answers[query] = resolve }))

    search.type('Prospect')
    await jest.advanceTimersByTimeAsync(400)
    search.type('Prospect Park')
    await jest.advanceTimersByTimeAsync(400)
    answers['Prospect Park']!([prospectPark])
    answers['Prospect']!([])
    await jest.advanceTimersByTimeAsync(0)

    expect(shown).toEqual([[prospectPark]])
  })

  it('stops a pending search and drops answers once cancelled', async () => {
    const { search, queries, shown } = searchWith()

    search.type('Prospect')
    search.cancel()
    await jest.advanceTimersByTimeAsync(400)

    expect(queries).toEqual([])
    expect(shown).toEqual([])
  })
})
