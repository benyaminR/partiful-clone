import {
  activityFeedSchema, apiErrorSchema, blastImageSchema, blastSchema, commentPhotoSchema, commentSchema, mentionableUsersSchema,
  type ActivityFeed, type Blast, type BlastReplyRequest, type BlastRequest, type Comment, type CommentPhoto, type CommentRequest, type MentionableUsers,
} from '@partiful-clone/shared'
import type { PickedPhoto } from '@/features/profile/profile-api'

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

/** Whom the viewer may @mention in a Comment on the Event. */
export async function fetchMentionableUsers(apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<ActivityFeedApiResult<MentionableUsers>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/mentionable-users`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = mentionableUsersSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, users: parsed.data.users } : { isOk: false, message: UNEXPECTED }
}

/** Uploads a photo to the Event as a Comment Photo, for the viewer's next Comment. `readFile` reads the picked photo's local file. */
export async function uploadCommentPhoto(
  apiUrl: string, eventId: string, photo: PickedPhoto, fetcher: typeof fetch, readFile: typeof fetch = fetch,
): Promise<ActivityFeedApiResult<{ photo: CommentPhoto }>> {
  let bytes: Blob
  try {
    bytes = await (await readFile(photo.uri)).blob()
  } catch {
    return { isOk: false, message: UNEXPECTED }
  }
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/comment-photos`, {
    method: 'POST', headers: { 'content-type': photo.mimeType ?? 'image/jpeg' }, body: bytes,
  })
  if (!result.isOk) return result
  const parsed = commentPhotoSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, photo: parsed.data } : { isOk: false, message: UNEXPECTED }
}

/** Sends a Host's or Cohost's Blast to the Event's Guests in its recipients. */
export async function sendBlast(apiUrl: string, eventId: string, request: BlastRequest, fetcher: typeof fetch): Promise<ActivityFeedApiResult<{ blast: Blast }>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/blasts`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
  })
  if (!result.isOk) return result
  const parsed = blastSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, blast: parsed.data } : { isOk: false, message: UNEXPECTED }
}

/** Uploads the image picked for a Blast, to send with it. `readFile` reads the picked image's local file. */
export async function uploadBlastImage(
  apiUrl: string, eventId: string, picked: PickedPhoto, fetcher: typeof fetch, readFile: typeof fetch = fetch,
): Promise<ActivityFeedApiResult<{ imageId: string }>> {
  let bytes: Blob
  try {
    bytes = await (await readFile(picked.uri)).blob()
  } catch {
    return { isOk: false, message: UNEXPECTED }
  }
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/blast-images`, {
    method: 'POST', headers: { 'content-type': picked.mimeType ?? 'image/jpeg' }, body: bytes,
  })
  if (!result.isOk) return result
  const parsed = blastImageSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, imageId: parsed.data.imageId } : { isOk: false, message: UNEXPECTED }
}

/** Posts a reply to a Blast the viewer got (or, for a Host or Cohost, any Blast of the Event). */
export async function replyToBlast(
  apiUrl: string, eventId: string, blastId: string, request: BlastReplyRequest, fetcher: typeof fetch,
): Promise<ActivityFeedApiResult<{ comment: Comment }>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/blasts/${blastId}/replies`, {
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
