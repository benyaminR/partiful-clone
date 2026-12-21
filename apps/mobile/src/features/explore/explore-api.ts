import { apiErrorSchema, citiesSchema, exploreCarouselsSchema, type City, type ExploreCarousels } from '@partiful-clone/shared'

/** What to ask the API for: a City, or the City nearest the device's position for Near me. */
export type ExploreRequest = { kind: 'city', cityId: string } | { kind: 'near-me', latitude: number, longitude: number }

export type CitiesResult = { isOk: true, cities: City[] } | { isOk: false, message: string }
export type ExploreCarouselsResult = { isOk: true, carousels: ExploreCarousels } | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

/** The Cities Explore can be switched to. `fetcher` must prove the signed-in User. */
export async function fetchCities(apiUrl: string, fetcher: typeof fetch): Promise<CitiesResult> {
  const answer = await request(fetcher, `${apiUrl}/explore/cities`)
  if (!answer.isOk) return answer
  const parsed = citiesSchema.safeParse(answer.json)
  return parsed.success ? { isOk: true, cities: parsed.data.cities } : { isOk: false, message: UNEXPECTED }
}

/** The carousels Explore shows for a City: its Collections and Trending. */
export async function fetchExploreCarousels(apiUrl: string, location: ExploreRequest, fetcher: typeof fetch): Promise<ExploreCarouselsResult> {
  const query = location.kind === 'city' ? `cityId=${location.cityId}` : `latitude=${location.latitude}&longitude=${location.longitude}`
  const answer = await request(fetcher, `${apiUrl}/explore?${query}`)
  if (!answer.isOk) return answer
  const parsed = exploreCarouselsSchema.safeParse(answer.json)
  return parsed.success ? { isOk: true, carousels: parsed.data } : { isOk: false, message: UNEXPECTED }
}

async function request(fetcher: typeof fetch, url: string): Promise<{ isOk: true, json: unknown } | { isOk: false, message: string }> {
  let answer: Response
  try {
    answer = await fetcher(url, { method: 'GET' })
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (answer.ok) return { isOk: true, json }
  const error = apiErrorSchema.safeParse(json)
  return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
}
