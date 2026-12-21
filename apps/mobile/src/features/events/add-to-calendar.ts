import { calendarFilePath, type EventPage } from '@partiful-clone/shared'

/** How long an Event with no end is taken to last, as the API takes it until the Event is Past. */
const DEFAULT_EVENT_HOURS = 6

/** What Add to calendar hands the device calendar (`expo-calendar`) for the Event. */
export interface DeviceCalendarEvent {
  title: string
  startDate: Date
  endDate: Date
  timeZone: string
  location?: string
  notes?: string
  url: string
}

/** The Event as the device calendar adds it: an Event without an end lasts 6 hours, and the entry links back to the Event. */
export function deviceCalendarEvent(event: Pick<EventPage, 'title' | 'startsAt' | 'endsAt' | 'timezone' | 'locationText' | 'description' | 'link'>): DeviceCalendarEvent {
  const startDate = new Date(event.startsAt)
  const endDate = event.endsAt === null ? new Date(startDate.getTime() + DEFAULT_EVENT_HOURS * 60 * 60 * 1000) : new Date(event.endsAt)
  return {
    title: event.title,
    startDate,
    endDate,
    timeZone: event.timezone,
    ...(event.locationText === null ? {} : { location: event.locationText }),
    ...(event.description === null ? {} : { notes: event.description }),
    url: event.link,
  }
}

/** Whether the Event has a Calendar File to share: the API serves none for a Draft, as it shows no Draft to non-Hosts. */
export const hasCalendarFile = (event: Pick<EventPage, 'status'>): boolean => event.status !== 'Draft'

/** The URL of the Event's Calendar File, the `.ics` link Google Calendar, iCal and Outlook add. */
export const calendarFileUrl = (apiUrl: string, eventId: string): string => `${apiUrl}${calendarFilePath(eventId)}`
