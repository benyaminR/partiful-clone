import {
  apiErrorSchema,
  approvalQueueSchema,
  autoRemindersSchema,
  contactMatchesSchema,
  eventPageSchema,
  eventSchema,
  guestListSchema,
  homeEventsResponseSchema,
  manageHostsSchema,
  invitePickerSchema,
  paidGuestsSchema,
  questionnaireResponsesSchema,
  type AddCohostRequest,
  type AutoReminders,
  type AutoRemindersRequest,
  type ChipInRequest,
  type ContactMatch,
  type ContactMatchingRequest,
  type CohostLinkRequest,
  type CreateEventRequest,
  type DatePollRequest,
  type DatePollVotesRequest,
  type DatePollWinnerRequest,
  type DisplayAndPrivacyRequest,
  type Event,
  type EventPage,
  type GuestList,
  type InviteMutualsRequest,
  type LinkedCommunityRequest,
  type InvitePicker,
  type ManageHosts,
  type MuteRequest,
  type PaidFlagRequest,
  type PaidGuest,
  type PendingGuest,
  type PosterId,
  type QuestionnaireRequest,
  type QuestionnaireResponses,
  type RsvpOptionsRequest,
  type RsvpRequest,
  type TicketCheckoutRequest,
  type TicketTiersRequest,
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

/** Clones the Event into a new Draft the viewer hosts, with its settings and content but none of its Guests. Hosts and Cohosts only. */
export const cloneEvent = (apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
  requestEvent(fetcher, `${apiUrl}/events/${eventId}/clone`, { method: 'POST' })

/** Mutes the Event for the viewer, so it sends them no Notifications, or unmutes it, and gives the updated Event page. */
export const setMute = (apiUrl: string, eventId: string, isMuted: boolean, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/mute`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ isMuted } satisfies MuteRequest),
  })

/** Stars the Event Interested for the viewer, or takes the star off, and gives the updated Event page. Never a Guest Status. */
export const setInterested = (apiUrl: string, eventId: string, isInterested: boolean, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/interested`, { method: isInterested ? 'PUT' : 'DELETE' })

/** Sets the viewer's Personal Reminder (Remind me) on the Event, or removes it, and gives the updated Event page. */
export const setPersonalReminder = (apiUrl: string, eventId: string, isSet: boolean, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/personal-reminder`, { method: isSet ? 'PUT' : 'DELETE' })

/** Polls the Guests on the Host's Date Poll Options instead of a fixed date, replacing earlier ones and their votes. Hosts and Cohosts only. */
export const saveDatePoll = (apiUrl: string, eventId: string, request: DatePollRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/date-poll`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request) })

/** Removes the Event's Date Poll before a winner is picked, so it keeps a fixed date. Hosts and Cohosts only. */
export const removeDatePoll = (apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/date-poll`, { method: 'DELETE' })

/** Votes for every Date Poll Option in `optionIds`, replacing the viewer's earlier votes. */
export const saveDatePollVotes = (apiUrl: string, eventId: string, optionIds: string[], fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/date-poll/votes`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ optionIds } satisfies DatePollVotesRequest),
  })

/** Picks the Date Poll's winner, which sets the Event's date, posts it to the Activity Feed and notifies the Guests. Hosts and Cohosts only. */
export const pickDatePollWinner = (apiUrl: string, eventId: string, optionId: string, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/date-poll/winner`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ optionId } satisfies DatePollWinnerRequest),
  })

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

/** Makes a GIF from the GIF picker the Event's Cover. */
export const pickGifCover = (apiUrl: string, eventId: string, gifId: string, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
  requestEvent(fetcher, `${apiUrl}/events/${eventId}/cover/gif`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ gifId }),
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

/** The Event page: the Event, its link, the signed-in User's Guest Status and the Guest List Preview. */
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

/** Saves a Host's or Cohost's Chip In for the Event, or turns it off, and gives the updated Event page. */
export const saveChipIn = (apiUrl: string, eventId: string, request: ChipInRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/chip-in`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
  })

/** Sets ("I paid") or clears the signed-in Guest's Paid Flag, never verified, and gives the updated Event page. */
export const setPaidFlag = (apiUrl: string, eventId: string, hasPaid: boolean, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/chip-in/paid`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ hasPaid } satisfies PaidFlagRequest),
  })

/** The Event's Guests who say they paid the Chip In, earliest first. Hosts and Cohosts only. */
export async function fetchPaidGuests(apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ guests: PaidGuest[] }>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/chip-in/paid-guests`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = paidGuestsSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, guests: parsed.data.guests } : { isOk: false, message: UNEXPECTED }
}

/** Saves a Host's or Cohost's Ticket Tiers for the Event and gives the updated Event page. */
export const saveTicketTiers = (apiUrl: string, eventId: string, request: TicketTiersRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/ticket-tiers`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
  })

/** The mock checkout: buys Tickets of a Ticket Tier, which always succeeds (ADR-0003), and gives the Event page with the buyer Going. */
export const checkOutTickets = (apiUrl: string, eventId: string, request: TicketCheckoutRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/tickets`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
  })

/** What Manage Hosts shows a Host or Cohost: the Host, the Cohosts, the Guests who could become Cohosts and the Cohost Link. */
export const fetchManageHosts = (apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ manageHosts: ManageHosts }>> =>
  requestManageHosts(fetcher, `${apiUrl}/events/${eventId}/hosts`, { method: 'GET' })

/** Makes a Guest of the Event a Cohost. */
export const addCohost = (apiUrl: string, eventId: string, userId: string, fetcher: typeof fetch): Promise<EventApiResult<{ manageHosts: ManageHosts }>> =>
  requestManageHosts(fetcher, `${apiUrl}/events/${eventId}/cohosts`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userId } satisfies AddCohostRequest),
  })

/** Takes a Cohost's host powers away. Nobody can remove the Host. */
export const removeCohost = (apiUrl: string, eventId: string, userId: string, fetcher: typeof fetch): Promise<EventApiResult<{ manageHosts: ManageHosts }>> =>
  requestManageHosts(fetcher, `${apiUrl}/events/${eventId}/cohosts/${userId}`, { method: 'DELETE' })

/** Turns Add Cohost Via Link on or off. */
export const setCohostLink = (apiUrl: string, eventId: string, isEnabled: boolean, fetcher: typeof fetch): Promise<EventApiResult<{ manageHosts: ManageHosts }>> =>
  requestManageHosts(fetcher, `${apiUrl}/events/${eventId}/cohost-link`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ isEnabled } satisfies CohostLinkRequest),
  })

/** The Invite Picker: the viewer's Mutuals and Contact Matches who are not yet Guests of the Event. */
export const fetchInvitePicker = (apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ invitePicker: InvitePicker }>> =>
  requestInvitePicker(fetcher, `${apiUrl}/events/${eventId}/mutuals`, { method: 'GET' })

/** Makes the viewer's Mutuals and Contact Matches Invited Guests of the Event, and gives those left to invite. */
export const inviteMutuals = (apiUrl: string, eventId: string, userIds: string[], fetcher: typeof fetch): Promise<EventApiResult<{ invitePicker: InvitePicker }>> =>
  requestInvitePicker(fetcher, `${apiUrl}/events/${eventId}/invites`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ userIds } satisfies InviteMutualsRequest),
  })

/** Contact Matching: sends the device contacts' phone numbers and gives the signed-in User's Contact Matches. */
export async function matchContacts(apiUrl: string, phoneNumbers: string[], fetcher: typeof fetch): Promise<EventApiResult<{ contactMatches: ContactMatch[] }>> {
  const result = await requestJson(fetcher, `${apiUrl}/me/contact-matches`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phoneNumbers } satisfies ContactMatchingRequest),
  })
  if (!result.isOk) return result
  const parsed = contactMatchesSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, contactMatches: parsed.data.contactMatches } : { isOk: false, message: UNEXPECTED }
}

/** Opens the Cohost Link with `token`, making the signed-in User a Cohost, and gives the Event. */
export const openCohostLink = (apiUrl: string, token: string, fetcher: typeof fetch): Promise<EventApiResult<{ event: Event }>> =>
  requestEvent(fetcher, `${apiUrl}/cohost-links/${encodeURIComponent(token)}/open`, { method: 'POST' })

/** Saves a Host's or Cohost's Visibility, Guest List Display and hidden address for the Event and gives the updated Event page. */
export const saveDisplayAndPrivacy = (apiUrl: string, eventId: string, request: DisplayAndPrivacyRequest, fetcher: typeof fetch): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/display-and-privacy`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
  })

/** Links the Event to a Community its viewer owns or is an Admin of, in place of any other; `null` unlinks it. Hosts and Cohosts only. */
export const saveLinkedCommunity = (
  apiUrl: string, eventId: string, communityId: LinkedCommunityRequest['communityId'], fetcher: typeof fetch,
): Promise<EventApiResult<{ event: EventPage }>> =>
  requestEventPage(fetcher, `${apiUrl}/events/${eventId}/linked-community`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ communityId } satisfies LinkedCommunityRequest),
  })

/** The Event's Auto-Reminders and when each was sent. Hosts and Cohosts only. */
export const fetchAutoReminders = (apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<{ autoReminders: AutoReminders }>> =>
  requestAutoReminders(fetcher, `${apiUrl}/events/${eventId}/auto-reminders`, { method: 'GET' })

/** Saves a Host's or Cohost's Auto-Reminders for the Event and gives them back. */
export const saveAutoReminders = (apiUrl: string, eventId: string, request: AutoRemindersRequest, fetcher: typeof fetch): Promise<EventApiResult<{ autoReminders: AutoReminders }>> =>
  requestAutoReminders(fetcher, `${apiUrl}/events/${eventId}/auto-reminders`, {
    method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
  })

/** The Event's Guests the signed-in User may see per its Guest List Display. */
export async function fetchGuestList(apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<EventApiResult<GuestList>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/guests`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = guestListSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, guests: parsed.data.guests } : { isOk: false, message: UNEXPECTED }
}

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

/** A Home tab the API lists: All, Next Up, Invites, Hosting, Interested, Following or Past, or the recently viewed list. */
export type HomeTab = 'all' | 'next-up' | 'invites' | 'hosting' | 'interested' | 'following' | 'past' | 'recently-viewed'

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

async function requestManageHosts(fetcher: typeof fetch, url: string, init: RequestInit): Promise<EventApiResult<{ manageHosts: ManageHosts }>> {
  const result = await requestJson(fetcher, url, init)
  if (!result.isOk) return result
  const parsed = manageHostsSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, manageHosts: parsed.data } : { isOk: false, message: UNEXPECTED }
}

async function requestInvitePicker(fetcher: typeof fetch, url: string, init: RequestInit): Promise<EventApiResult<{ invitePicker: InvitePicker }>> {
  const result = await requestJson(fetcher, url, init)
  if (!result.isOk) return result
  const parsed = invitePickerSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, invitePicker: parsed.data } : { isOk: false, message: UNEXPECTED }
}

async function requestAutoReminders(fetcher: typeof fetch, url: string, init: RequestInit): Promise<EventApiResult<{ autoReminders: AutoReminders }>> {
  const result = await requestJson(fetcher, url, init)
  if (!result.isOk) return result
  const parsed = autoRemindersSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, autoReminders: parsed.data } : { isOk: false, message: UNEXPECTED }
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
