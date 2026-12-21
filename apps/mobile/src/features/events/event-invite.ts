import type { Event } from '@partiful-clone/shared'

/** The scheme of the app's deep links (ADR-0005), as set in `app.json`. */
const LINK_SCHEME = 'partiful-clone'

/** The custom-scheme deep link that opens an Event in the app. */
export const eventLink = (eventId: string): string => `${LINK_SCHEME}://e/${eventId}`

/**
 * The API's Event Preview Page for an Event (ADR-0005): an http link that messaging apps unfurl
 * into a preview card and that redirects into the app at the Event Link.
 */
export const eventPreviewPageUrl = (apiUrl: string, eventId: string): string => `${apiUrl.replace(/\/+$/, '')}/e/${eventId}`

/**
 * What the native share sheet sends when a Host invites people to an Event. The link goes only in `message`:
 * Android ignores `url`, and iOS would show the link twice if both carried it.
 */
export function eventInviteShare(apiUrl: string, { id, title }: Pick<Event, 'id' | 'title'>): { title: string, message: string } {
  return { title, message: `You're invited to ${title}! RSVP here: ${eventPreviewPageUrl(apiUrl, id)}` }
}
