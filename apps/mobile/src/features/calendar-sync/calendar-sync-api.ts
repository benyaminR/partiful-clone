import { apiErrorSchema, calendarSyncSchema, type CalendarSync } from '@partiful-clone/shared'
import type { SignedInFetch } from '@/features/auth/signed-in-fetch'

/** What the API made of a Calendar Sync read or regenerate: where the feed is, or a message to show. */
export type CalendarSyncResult = { isLoaded: true, calendarSync: CalendarSync } | { isLoaded: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

export const readCalendarSync = (signedInFetch: SignedInFetch): Promise<CalendarSyncResult> =>
  requestCalendarSync(() => signedInFetch('/me/calendar-sync'))

/** Gives the User a new Calendar Sync Feed URL; the old one stops working. */
export const regenerateCalendarSync = (signedInFetch: SignedInFetch): Promise<CalendarSyncResult> =>
  requestCalendarSync(() => signedInFetch('/me/calendar-sync/regenerate', { method: 'POST' }))

/** The URL of the User's Calendar Sync Feed, which Google Calendar, iCal and Outlook subscribe to. */
export const calendarSyncFeedUrl = (apiUrl: string, feedPath: string): string => `${apiUrl}${feedPath}`

/** The feed URL under the `webcal` scheme, which opens the device's calendar app to subscribe to it. */
export const calendarSubscriptionUrl = (feedUrl: string): string => feedUrl.replace(/^https?:\/\//, 'webcal://')

async function requestCalendarSync(send: () => Promise<Response>): Promise<CalendarSyncResult> {
  let answer: Response
  try {
    answer = await send()
  } catch {
    return { isLoaded: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (!answer.ok) {
    const error = apiErrorSchema.safeParse(json)
    return { isLoaded: false, message: error.success ? error.data.message : UNEXPECTED }
  }
  const calendarSync = calendarSyncSchema.safeParse(json)
  return calendarSync.success ? { isLoaded: true, calendarSync: calendarSync.data } : { isLoaded: false, message: UNEXPECTED }
}
