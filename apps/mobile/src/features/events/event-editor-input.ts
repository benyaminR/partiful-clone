import {
  createEventRequestSchema, type CreateEventRequest, type Effect, type Event, type EventPage, type LocationCoordinates, type LocationSuggestion, type Theme, type TitleFont,
} from '@partiful-clone/shared'
import type { InputReading } from '@/features/auth/auth-input'
import type { CustomFieldInput, EventSectionInput } from './custom-fields-input'
import { zonedTimeToUtc } from './zoned-time'

/** What the Event editor's fields hold. Dates are `YYYY-MM-DD`, times `HH:MM`, both in `timezone`. */
export interface EventEditorInput {
  title: string
  startDate: string
  startTime: string
  /** Blank means the end is on the start date. */
  endDate: string
  /** Blank means the Event has no end. */
  endTime: string
  timezone: string
  locationText: string
  /** The coordinates of the Location Suggestion the Host picked; `null` once they type over it, or for free text. */
  locationCoordinates: LocationCoordinates | null
  /** The city of the Location Suggestion the Host picked; `null` once they type over it, or for free text. */
  locationCity: string | null
  description: string
  titleFont: TitleFont
  theme: Theme
  effect: Effect
  /** Blank means Unlimited. */
  capacity: string
  waitlistEnabled: boolean
  plusOneLimit: number
  /** In the order the Event page shows them. */
  customFields: CustomFieldInput[]
  /** In the order the Event page shows them. */
  sections: EventSectionInput[]
  /** Require Guest Approval: an RSVP of Going or Maybe makes the Guest Pending until a Host decides. */
  requiresGuestApproval: boolean
}

/** The editor's fields checked against the API's contract: the request to send, or the first problem to show. */
export function readEventEditorInput(input: EventEditorInput): InputReading<CreateEventRequest> {
  const time = readEventEditorTime(input)
  if (!time.isValid) return time

  const parsed = createEventRequestSchema.safeParse({
    title: input.title,
    startsAt: time.request.startsAt,
    endsAt: time.request.endsAt ?? undefined,
    timezone: input.timezone,
    locationText: input.locationText,
    locationCoordinates: input.locationCoordinates ?? undefined,
    locationCity: input.locationCity ?? undefined,
    description: input.description,
    titleFont: input.titleFont,
    theme: input.theme,
    effect: input.effect,
    capacity: readCapacity(input.capacity),
    waitlistEnabled: input.waitlistEnabled,
    plusOneLimit: input.plusOneLimit,
    customFields: input.customFields,
    sections: input.sections,
    requiresGuestApproval: input.requiresGuestApproval,
  })
  if (!parsed.success) return { isValid: false, message: parsed.error.issues[0]?.message ?? 'Check your Event' }
  const { customFields, ...details } = parsed.data
  return { isValid: true, request: { ...withoutUndefined(details), customFields: customFields.map(withoutUndefined) } }
}

/** The editor's date and time fields as UTC instants, the way an Event holds them, or the first problem to show. */
export function readEventEditorTime(
  input: Pick<EventEditorInput, 'startDate' | 'startTime' | 'endDate' | 'endTime' | 'timezone'>,
): InputReading<Pick<Event, 'startsAt' | 'endsAt' | 'timezone'>> {
  const startDate = readDate(input.startDate)
  if (startDate === undefined) return { isValid: false, message: 'Enter the start date as YYYY-MM-DD' }
  const startTime = readTime(input.startTime)
  if (startTime === undefined) return { isValid: false, message: 'Enter the start time as HH:MM (24-hour)' }

  let endsAt: string | null = null
  if (input.endTime.trim() !== '') {
    const endDate = input.endDate.trim() === '' ? startDate : readDate(input.endDate)
    if (endDate === undefined) return { isValid: false, message: 'Enter the end date as YYYY-MM-DD' }
    const endTime = readTime(input.endTime)
    if (endTime === undefined) return { isValid: false, message: 'Enter the end time as HH:MM (24-hour)' }
    endsAt = zonedTimeToUtc({ ...endDate, ...endTime }, input.timezone).toISOString()
  }

  const startsAt = zonedTimeToUtc({ ...startDate, ...startTime }, input.timezone).toISOString()
  return { isValid: true, request: { startsAt, endsAt, timezone: input.timezone } }
}

/** The editor's fields filled with an Event's details, so its Host can edit them. */
export function toEventEditorInput(
  event: Pick<
    EventPage,
    'title' | 'startsAt' | 'endsAt' | 'timezone' | 'locationText' | 'locationCoordinates' | 'locationCity' | 'description' | 'titleFont' | 'theme' | 'effect'
    | 'capacity' | 'waitlistEnabled' | 'plusOneLimit' | 'customFields' | 'sections' | 'requiresGuestApproval'
  >,
): EventEditorInput {
  const start = toWallClock(event.startsAt, event.timezone)
  const end = event.endsAt === null ? undefined : toWallClock(event.endsAt, event.timezone)
  return {
    title: event.title,
    startDate: start.date,
    startTime: start.time,
    endDate: end === undefined || end.date === start.date ? '' : end.date,
    endTime: end?.time ?? '',
    timezone: event.timezone,
    locationText: event.locationText ?? '',
    locationCoordinates: event.locationCoordinates,
    locationCity: event.locationCity,
    description: event.description ?? '',
    titleFont: event.titleFont,
    theme: event.theme,
    effect: event.effect,
    capacity: event.capacity === null ? '' : String(event.capacity),
    waitlistEnabled: event.waitlistEnabled,
    plusOneLimit: event.plusOneLimit,
    customFields: event.customFields.map(({ label, icon, url }) => ({ label, icon, url: url ?? '' })),
    sections: event.sections.map(({ title, body }) => ({ title, body })),
    requiresGuestApproval: event.requiresGuestApproval,
  }
}

/** The editor's fields with a picked Location Suggestion as the Event's location, coordinates, city and all. */
export const pickLocationSuggestion = (input: EventEditorInput, { label, latitude, longitude, city }: LocationSuggestion): EventEditorInput =>
  ({ ...input, locationText: label, locationCoordinates: { latitude, longitude }, locationCity: city })

/** The editor's fields with the location the Host typed: free text, which has no coordinates or city. */
export const typeLocation = (input: EventEditorInput, locationText: string): EventEditorInput =>
  ({ ...input, locationText, locationCoordinates: null, locationCity: null })

/** The `YYYY-MM-DD` date and `HH:MM` time `timezone`'s wall clock shows at the UTC instant `instant`. */
export function toWallClock(instant: string, timezone: string): { date: string, time: string } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(new Date(instant))
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? ''
  return { date: `${part('year')}-${part('month')}-${part('day')}`, time: `${part('hour')}:${part('minute')}` }
}

/** The Capacity field as a number, or `null` (Unlimited) when blank. Text that is no number becomes `NaN`, which the contract rejects. */
const readCapacity = (text: string): number | null => (text.trim() === '' ? null : Number(text.trim()))

export function readDate(text: string): { year: number, month: number, day: number } | undefined {
  const match = text.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/)
  if (match === null) return undefined
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? { year, month, day } : undefined
}

export function readTime(text: string): { hour: number, minute: number } | undefined {
  const match = text.trim().match(/^(\d{1,2}):(\d{2})$/)
  if (match === null) return undefined
  const [hour, minute] = [Number(match[1]), Number(match[2])]
  return hour < 24 && minute < 60 ? { hour, minute } : undefined
}

const withoutUndefined = <T extends object>(object: T): T =>
  Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined)) as T
