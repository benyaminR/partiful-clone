import {
  apiErrorSchema,
  eventSchema,
  hostingEventsResponseSchema,
  type CreateEventRequest,
  type Event,
  type PosterId,
} from '@partiful-clone/shared'
import type { PickedPhoto } from '@/features/profile/profile-api'

/** What the API made of a request: the answer, or a message to show. */
export type EventApiResult<Answer> = ({ isOk: true } & Answer) | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

/** Creates a Draft Event. `fetcher` must prove the signed-in User (see `createAuthorizedFetch`). */
export const createEvent = (apiUrl: string, request: CreateEventRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
  requestEvent(fetcher, `${apiUrl}/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request) })

/** Moves a Draft to Published. */
export const publishEvent = (apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
  requestEvent(fetcher, `${apiUrl}/events/${eventId}/publish`, { method: 'POST' })

/** Makes a Poster from the bundled library the Event's Cover. */
export const choosePoster = (apiUrl: string, eventId: string, posterId: PosterId, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
  requestEvent(fetcher, `${apiUrl}/events/${eventId}/cover`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ posterId }),
  })

/** Uploads an image as the Event's Cover. `readFile` reads the picked image's local file. */
export async function uploadCover(
  apiUrl: string, eventId: string, image: PickedPhoto, fetcher: typeof fetch, readFile: typeof fetch = fetch,
): Promise<EventApiResult<{ event: Event }>> {
  let bytes: Blob
  try {
    bytes = await (await readFile(image.uri)).blob()
  } catch {
    return { isOk: false, message: UNEXPECTED }
  }
  return requestEvent(fetcher, `${apiUrl}/events/${eventId}/cover/upload`, {
    method: 'PUT', headers: { 'content-type': image.mimeType ?? 'image/jpeg' }, body: bytes,
  })
}

export const fetchEvent = (apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
  requestEvent(fetcher, `${apiUrl}/events/${eventId}`, { method: 'GET' })

/** The Events the signed-in User hosts, Drafts included, soonest first. */
export async function fetchHostingEvents(apiUrl: string, fetcher: typeof fetch): Promise<EventApiResult<{ events: Event[] }>> {
  const result = await requestJson(fetcher, `${apiUrl}/home/hosting`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = hostingEventsResponseSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, events: parsed.data.events } : { isOk: false, message: UNEXPECTED }
}

async function requestEvent(fetcher: typeof fetch, url: string, init: RequestInit): Promise<EventApiResult<{ event: Event }>> {
  const result = await requestJson(fetcher, url, init)
  if (!result.isOk) return result
  const parsed = eventSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, event: parsed.data } : { isOk: false, message: UNEXPECTED }
}

async function requestJson(fetcher: typeof fetch, url: string, init: RequestInit): Promise<EventApiResult<{ json: unknown }>> {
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
