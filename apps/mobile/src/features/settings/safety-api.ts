import { apiErrorSchema, blockListSchema, optOutListSchema, type BlockList, type OptOutList } from '@partiful-clone/shared'

/** What the API made of a request: the answer, or a message to show. */
export type SafetyApiResult<Answer = object> = ({ isOk: true } & Answer) | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

/** The signed-in User's Block List. `fetcher` must prove the signed-in User (see `createAuthorizedFetch`). */
export async function fetchBlockList(apiUrl: string, fetcher: typeof fetch): Promise<SafetyApiResult<BlockList>> {
  const result = await requestJson(fetcher, `${apiUrl}/me/blocks`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = blockListSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, ...parsed.data } : { isOk: false, message: UNEXPECTED }
}

/** Blocks the User. */
export const blockUser = (apiUrl: string, userId: string, fetcher: typeof fetch): Promise<SafetyApiResult> =>
  request(fetcher, `${apiUrl}/users/${userId}/block`, { method: 'PUT' })

/** Unblocks the User. */
export const unblockUser = (apiUrl: string, userId: string, fetcher: typeof fetch): Promise<SafetyApiResult> =>
  request(fetcher, `${apiUrl}/users/${userId}/block`, { method: 'DELETE' })

/** The signed-in User's Opt-Out List. */
export async function fetchOptOutList(apiUrl: string, fetcher: typeof fetch): Promise<SafetyApiResult<OptOutList>> {
  const result = await requestJson(fetcher, `${apiUrl}/me/opt-outs`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = optOutListSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, ...parsed.data } : { isOk: false, message: UNEXPECTED }
}

/** Opts out of the Host's invites. */
export const optOutOfHost = (apiUrl: string, hostId: string, fetcher: typeof fetch): Promise<SafetyApiResult> =>
  request(fetcher, `${apiUrl}/users/${hostId}/opt-out`, { method: 'PUT' })

/** Takes the Host off the Opt-Out List, taking their invites again. */
export const removeOptOut = (apiUrl: string, hostId: string, fetcher: typeof fetch): Promise<SafetyApiResult> =>
  request(fetcher, `${apiUrl}/users/${hostId}/opt-out`, { method: 'DELETE' })

async function request(fetcher: typeof fetch, url: string, init: RequestInit): Promise<SafetyApiResult> {
  const result = await requestJson(fetcher, url, init)
  return result.isOk ? { isOk: true } : result
}

async function requestJson(fetcher: typeof fetch, url: string, init: RequestInit): Promise<SafetyApiResult<{ json: unknown }>> {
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
