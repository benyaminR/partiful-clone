import {
  apiErrorSchema, mutualsSchema, upcomingPublicEventsSchema, userProfileSchema, type Event, type Mutual, type UserProfile,
} from '@partiful-clone/shared'

/** What the API made of a request: the answer, or a message to show. */
export type UserProfileApiResult<Answer> = ({ isOk: true } & Answer) | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

/** A User's profile as the viewer sees it, with its Followers. `fetcher` must prove the signed-in User (see `createAuthorizedFetch`). */
export const fetchUserProfile = (apiUrl: string, userId: string, fetcher: typeof fetch): Promise<UserProfileApiResult<{ profile: UserProfile }>> =>
  requestUserProfile(fetcher, `${apiUrl}/users/${userId}`, { method: 'GET' })

/** Follows the User, and gives their profile back. */
export const followUser = (apiUrl: string, userId: string, fetcher: typeof fetch): Promise<UserProfileApiResult<{ profile: UserProfile }>> =>
  requestUserProfile(fetcher, `${apiUrl}/users/${userId}/follow`, { method: 'PUT' })

/** Unfollows the User, and gives their profile back. */
export const unfollowUser = (apiUrl: string, userId: string, fetcher: typeof fetch): Promise<UserProfileApiResult<{ profile: UserProfile }>> =>
  requestUserProfile(fetcher, `${apiUrl}/users/${userId}/follow`, { method: 'DELETE' })

/** The upcoming Public Events the User hosts, soonest first. */
export async function fetchUpcomingPublicEvents(apiUrl: string, userId: string, fetcher: typeof fetch): Promise<UserProfileApiResult<{ events: Event[] }>> {
  const result = await requestJson(fetcher, `${apiUrl}/users/${userId}/events`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = upcomingPublicEventsSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, events: parsed.data.events } : { isOk: false, message: UNEXPECTED }
}

/** The signed-in User's Mutuals. */
export async function fetchMutuals(apiUrl: string, fetcher: typeof fetch): Promise<UserProfileApiResult<{ mutuals: Mutual[] }>> {
  const result = await requestJson(fetcher, `${apiUrl}/me/mutuals`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = mutualsSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, mutuals: parsed.data.mutuals } : { isOk: false, message: UNEXPECTED }
}

async function requestUserProfile(fetcher: typeof fetch, url: string, init: RequestInit): Promise<UserProfileApiResult<{ profile: UserProfile }>> {
  const result = await requestJson(fetcher, url, init)
  if (!result.isOk) return result
  const profile = userProfileSchema.safeParse(result.json)
  return profile.success ? { isOk: true, profile: profile.data } : { isOk: false, message: UNEXPECTED }
}

async function requestJson(fetcher: typeof fetch, url: string, init: RequestInit): Promise<UserProfileApiResult<{ json: unknown }>> {
  let answer: Response
  try {
    answer = await fetcher(url, init)
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (answer.ok) return { isOk: true, json }
  const error = apiErrorSchema.safeParse(json)
  return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
}
