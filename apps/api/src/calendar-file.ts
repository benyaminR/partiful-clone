import { eventLink } from '@partiful-clone/shared'
import { DEFAULT_EVENT_HOURS } from './event-routes.ts'
import type { events } from './schema.ts'

export type CalendarFileEvent = Pick<
  typeof events.$inferSelect,
  'id' | 'status' | 'title' | 'startsAt' | 'endsAt' | 'description' | 'locationText' | 'locationCity' | 'isAddressHiddenUntilGoing'
>

/**
 * The Event's Calendar File: an iCalendar (RFC 5545) file with the Event as its one VEVENT, which Google Calendar,
 * iCal and Outlook add. An Event without an end lasts 6 hours, as it does until it is Past; an address hidden until
 * Going shows only its city, since anyone holding the link may fetch the file.
 */
export function renderCalendarFile(event: CalendarFileEvent, now: Date): string {
  const endsAt = event.endsAt ?? new Date(event.startsAt.getTime() + DEFAULT_EVENT_HOURS * 60 * 60 * 1000)
  const location = event.isAddressHiddenUntilGoing ? event.locationCity : event.locationText
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Partiful Clone//Calendar File//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.id}@partiful-clone`,
    `DTSTAMP:${toUtcDateTime(now)}`,
    `DTSTART:${toUtcDateTime(event.startsAt)}`,
    `DTEND:${toUtcDateTime(endsAt)}`,
    `SUMMARY:${escapeText(event.title)}`,
    ...(location === null ? [] : [`LOCATION:${escapeText(location)}`]),
    ...(event.description === null ? [] : [`DESCRIPTION:${escapeText(event.description)}`]),
    `URL:${eventLink(event.id)}`,
    `STATUS:${event.status === 'Cancelled' ? 'CANCELLED' : 'CONFIRMED'}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lines.map(foldLine).join('\r\n') + '\r\n'
}

/** A UTC date-time as iCalendar writes it, e.g. `20270116T000000Z`. */
const toUtcDateTime = (date: Date): string => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** Escapes iCalendar TEXT: backslashes, semicolons, commas and line breaks. */
const escapeText = (text: string): string =>
  text.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')

/** Folds a content line into lines of at most 75 octets, each continuation starting with a space. */
function foldLine(line: string): string {
  const folded: string[] = []
  let current = ''
  for (const character of line) {
    // A continuation line's leading space counts toward its 75 octets.
    const limit = folded.length === 0 ? 75 : 74
    if (Buffer.byteLength(current + character) > limit) {
      folded.push(current)
      current = ''
    }
    current += character
  }
  folded.push(current)
  return folded.join('\r\n ')
}
