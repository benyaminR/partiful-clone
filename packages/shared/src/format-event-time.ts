/** An Event's start, end and timezone, as the API stores them (`Date`) or sends them (ISO string). */
export interface EventTime {
  startsAt: string | Date
  endsAt: string | Date | null
  timezone: string
}

/**
 * An Event's date and time as its page shows them, in the Event's timezone with the zone named,
 * e.g. `Fri, Jan 15, 2027 · 7:00 PM – 11:30 PM EST`.
 */
export function formatEventTime({ startsAt, endsAt, timezone }: EventTime): string {
  const start = new Date(startsAt)
  const startText = `${formatDate(start, timezone)} · ${formatTime(start, timezone)}`
  const zone = zoneName(start, timezone)
  if (endsAt === null) return `${startText} ${zone}`

  const end = new Date(endsAt)
  const endDate = formatDate(end, timezone)
  const endText = endDate === formatDate(start, timezone) ? formatTime(end, timezone) : `${endDate} · ${formatTime(end, timezone)}`
  return `${startText} – ${endText} ${zone}`
}

const formatDate = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(date)

// Newer ICU puts a narrow no-break space before AM/PM; a plain space reads the same everywhere.
const formatTime = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(date).replace(/\s/g, ' ')

const zoneName = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' }).formatToParts(date)
    .find((part) => part.type === 'timeZoneName')?.value ?? timeZone
