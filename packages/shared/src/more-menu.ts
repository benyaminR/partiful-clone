import { z } from 'zod'

/** `PUT /events/:id/mute`: the signed-in Guest, Host or Cohost mutes the Event (no Notifications from it) or unmutes it. */
export const muteRequestSchema = z.object({
  isMuted: z.boolean(),
})

export type MuteRequest = z.infer<typeof muteRequestSchema>

/** The API path of the Event's Calendar File: the `.ics` that Google Calendar, iCal and Outlook add. */
export const calendarFilePath = (eventId: string): string => `/e/${eventId}/calendar.ics`
