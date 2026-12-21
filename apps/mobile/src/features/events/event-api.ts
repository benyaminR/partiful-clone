import {
  apiErrorSchema,
  approvalQueueSchema,
  eventPageSchema,
  eventSchema,
  homeEventsResponseSchema,
  questionnaireResponsesSchema,
  type CreateEventRequest,
  type Event,
  type EventPage,
  type PendingGuest,
  type PosterId,
  type QuestionnaireRequest,
  type QuestionnaireResponses,
  type RsvpOptionsRequest,
  type RsvpRequest,
  type UpdateEventRequest,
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

/** Replaces the Event's details with a Host's edit. */
export const updateEvent = (apiUrl: string, eventId: string, request: UpdateEventRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
  requestEvent(fetcher, `${apiUrl}/events/${eventId}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request) })

/** Cancels a Published Event: it stays viewable as Cancelled and every Guest gets a Notification. */
export const cancelEvent = (apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
  requestEvent(fetcher, `${apiUrl}/events/${eventId}/cancel`, { method: 'POST' })

/** Deletes the Event and everything on it. Only its Host may. */
export async function deleteEvent(apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<object>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}`, { method: 'DELETE' })
  return result.isOk ? { isOk: true } : result
}

/** Makes a Poster from the bundled library the Event's Cover. */
export const pickPoster = (apiUrl: string, eventId: string, posterId: PosterId, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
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

/** The Event page: the Event, its link, the signed-in User's Guest Status and the guest list preview. */
export const fetchEvent = (apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}`, { method: 'GET' })

/** RSVPs the signed-in User to the Event, with their Plus Ones, and gives the updated Event page. */
export const rsvp = (apiUrl: string, eventId: string, request: RsvpRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/rsvp`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(request),
  })

/** Saves a Host's or Cohost's RSVP Options for the Event and gives the updated Event page. */
export const saveRsvpOptions = (apiUrl: string, eventId: string, request: RsvpOptionsRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/rsvp-options`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
  })

/** Saves a Host's or Cohost's Questionnaire for the Event and gives the updated Event page. */
export const saveQuestionnaire = (apiUrl: string, eventId: string, request: QuestionnaireRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/questionnaire`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
  })

/** The Questionnaire's questions and each Guest's answers to them. Hosts and Cohosts only. */
export async function fetchQuestionnaireResponses(apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<QuestionnaireResponses>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/questionnaire-responses`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = questionnaireResponsesSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, ...parsed.data } : { isOk: false, message: UNEXPECTED }
}

/** The Guests' responses to the Questionnaire as CSV, to share. Hosts and Cohosts only. */
export async function exportQuestionnaireResponses(apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ csv: string }>> {
  let answer: Response
  try {
    answer = await fetcher(`${apiUrl}/events/${eventId}/questionnaire-responses.csv`, { method: 'GET' })
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  if (answer.ok) return { isOk: true, csv: await answer.text() }
  const error = apiErrorSchema.safeParse(await answer.json().catch(() => undefined))
  return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
}

/** A Home tab the API lists: Next Up, Invites, Hosting or Past. */
export type HomeTab = 'next-up' | 'invites' | 'hosting' | 'past'

/** The Events of a Home tab: soonest first, or most recent first for Past. */
export async function fetchHomeEvents(apiUrl: string, tab: HomeTab, fetcher: typeof fetch): Promise<EventApiResult<{ events: Event[] }>> {
  const result = await requestJson(fetcher, `${apiUrl}/home/${tab}`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = homeEventsResponseSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, events: parsed.data.events } : { isOk: false, message: UNEXPECTED }
}

/** The Event's Approval Queue: its Pending Guests, longest Pending first. Hosts and Cohosts only. */
export const fetchApprovalQueue = (apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ guests: PendingGuest[] }>> =>
  requestApprovalQueue(fetcher, `${apiUrl}/events/${eventId}/approval-queue`, { method: 'GET' })

/** Approves a Pending Guest, giving them the Guest Status their RSVP chose, and gives the Pending Guests left. */
export const approveGuest = (apiUrl: string, eventId: string, guestId: string, fetcher: typeof fetch): Promise<EventApiResult<{ guests: PendingGuest[] }>> =>
  requestApprovalQueue(fetcher, `${apiUrl}/events/${eventId}/guests/${guestId}/approve`, { method: 'POST' })

/** Declines a Pending Guest, making them Declined, and gives the Pending Guests left. */
export const declineGuest = (apiUrl: string, eventId: string, guestId: string, fetcher: typeof fetch): Promise<EventApiResult<{ guests: PendingGuest[] }>> =>
  requestApprovalQueue(fetcher, `${apiUrl}/events/${eventId}/guests/${guestId}/decline`, { method: 'POST' })

async function requestApprovalQueue(fetcher: typeof fetch, url: string, init: RequestInit): Promise<EventApiResult<{ guests: PendingGuest[] }>> {
  const result = await requestJson(fetcher, url, init)
  if (!result.isOk) return result
  const parsed = approvalQueueSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, guests: parsed.data.guests } : { isOk: false, message: UNEXPECTED }
}

async function requestEvent(fetcher: typeof fetch, url: string, init: RequestInit): Promise<EventApiResult<{ event: Event }>> {
  const result = await requestJson(fetcher, url, init)
  if (!result.isOk) return result
  const parsed = eventSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, event: parsed.data } : { isOk: false, message: UNEXPECTED }
}

async function requestEventPage(fetcher: typeof fetch, url: string, init: RequestInit): Promise<EventApiResult<{ event: EventPage }>> {
  const result = await requestJson(fetcher, url, init)
  if (!result.isOk) return result
  const parsed = eventPageSchema.safeParse(result.json)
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
