import { z } from 'zod'

/**
 * The API path of a User's Calendar Sync Feed: the `.ics` that Google Calendar, iCal and Outlook add and fetch again.
 * Its secret token is the only proof of whose feed it is, so calendar apps fetch it without signing in.
 */
export const calendarSyncFeedPath = (token: string): string => `/calendar-sync/${token}/calendar.ics`

/** `GET /me/calendar-sync` and `POST /me/calendar-sync/regenerate`: where the signed-in User's Calendar Sync Feed is. */
export const calendarSyncSchema = z.object({
  feedPath: z.string().min(1),
})

export type CalendarSync = z.infer<typeof calendarSyncSchema>
