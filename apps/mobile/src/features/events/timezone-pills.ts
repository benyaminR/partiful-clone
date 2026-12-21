/** One of the Timezone pills on a Public Event's page: the zone its date and time show in once picked. */
export type TimezonePill = { timezone: string, label: string }

/** The Event's timezone pills: its own zone and, when the viewer is elsewhere, theirs, each named as it reads when the Event starts. */
export function timezonePills(event: { startsAt: string, timezone: string }, viewerTimezone: string): TimezonePill[] {
  const start = new Date(event.startsAt)
  const eventPill = { timezone: event.timezone, label: `Event time (${zoneName(start, event.timezone)})` }
  if (viewerTimezone === event.timezone) return [eventPill]
  return [eventPill, { timezone: viewerTimezone, label: `Your time (${zoneName(start, viewerTimezone)})` }]
}

const zoneName = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' }).formatToParts(date)
    .find((part) => part.type === 'timeZoneName')?.value ?? timeZone
