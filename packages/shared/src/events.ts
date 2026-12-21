import { z } from 'zod'

/** Where an Event is in its lifecycle. Drafts are visible only to their Host and Cohosts. */
export const EVENT_STATUSES = ['Draft', 'Published', 'Cancelled'] as const

export const eventStatusSchema = z.enum(EVENT_STATUSES)

export type EventStatus = z.infer<typeof eventStatusSchema>

/** A date/time with an offset, normalised to UTC. */
const instantSchema = z.iso.datetime({ offset: true, error: 'Pick a date and time' })
  .transform((dateTime) => new Date(dateTime).toISOString())

/** An IANA timezone such as `America/New_York`, the zone the Event's times are shown in. */
const timezoneSchema = z.string().refine(isIanaTimezone, { error: 'Pick a valid timezone' })

function isIanaTimezone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: timezone })
    return true
  } catch {
    return false
  }
}

/** Optional free text: trimmed, and left out when blank. */
const optionalTextSchema = z.string().trim().optional()
  .transform((text) => (text === '' ? undefined : text))

/** `POST /events`: a new Event, created as a Draft. */
export const createEventRequestSchema = z.object({
  title: z.string().trim().min(1, { error: 'Give your Event a title' }).max(200, { error: 'The title is too long' }),
  startsAt: instantSchema,
  endsAt: instantSchema.optional(),
  timezone: timezoneSchema,
  locationText: optionalTextSchema,
  description: optionalTextSchema,
}).refine((event) => event.endsAt === undefined || event.endsAt > event.startsAt, {
  error: 'The end must be after the start',
  path: ['endsAt'],
})

export type CreateEventRequest = z.input<typeof createEventRequestSchema>

/** The Host as an Event shows them. */
export const eventHostSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
})

/** An Event as the API answers it. Times are UTC; `timezone` is the zone to show them in. */
export const eventSchema = z.object({
  id: z.uuid(),
  status: eventStatusSchema,
  title: z.string(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime().nullable(),
  timezone: z.string(),
  locationText: z.string().nullable(),
  description: z.string().nullable(),
  host: eventHostSchema,
})

export type Event = z.infer<typeof eventSchema>

/** A Home tab (`GET /home/hosting`, `/home/next-up`, `/home/invites`): its Events, soonest first. */
export const homeEventsResponseSchema = z.object({
  events: z.array(eventSchema),
})

export type HomeEventsResponse = z.infer<typeof homeEventsResponseSchema>

/** The custom URL scheme of the app's share links (ADR-0005). */
export const LINK_SCHEME = 'partiful-clone'

/** The deep link that opens an Event in the app, e.g. `partiful-clone://e/{id}` (ADR-0005). */
export const eventLink = (eventId: string): string => `${LINK_SCHEME}://e/${eventId}`
