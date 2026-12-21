import {
  apiErrorSchema,
  eventSchema,
  hostingEventsResponseSchema,
  type CreateEventRequest,
  type Event,
  type UpdateEventRequest,
} from '@partiful-clone/shared'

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

/** Replaces the Event's details with a Host's edit. */
export const updateEvent = (apiUrl: string, eventId: string, request: UpdateEventRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
  requestEvent(fetcher, `${apiUrl}/events/${eventId}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request) })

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
