import { activityFeedSchema, apiErrorSchema, commentSchema, type ActivityFeed, type Comment, type CommentRequest } from '@partiful-clone/shared'

/** What the API made of a request: the answer, or a message to show. */
export type ActivityFeedApiResult<Answer> = ({ isOk: true } & Answer) | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

/** The Event's Comments with their replies, and whether the viewer may comment. `fetcher` must prove the signed-in User. */
export async function fetchActivityFeed(apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<ActivityFeedApiResult<{ feed: ActivityFeed }>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/activity-feed`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = activityFeedSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, feed: parsed.data } : { isOk: false, message: UNEXPECTED }
}

/** Posts a Comment on the Event's Activity Feed, or a reply to one of its Comments. */
export async function postComment(apiUrl: string, eventId: string, request: CommentRequest, fetcher: typeof fetch): Promise<ActivityFeedApiResult<{ comment: Comment }>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/comments`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
  })
  if (!result.isOk) return result
  const parsed = commentSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, comment: parsed.data } : { isOk: false, message: UNEXPECTED }
}

async function requestJson(fetcher: typeof fetch, url: string, init: RequestInit): Promise<ActivityFeedApiResult<{ json: unknown }>> {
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
