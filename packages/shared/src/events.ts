import { z } from 'zod'
import { coverSchema } from './covers.ts'
import { MAX_CUSTOM_FIELDS, MAX_EVENT_SECTIONS, customFieldSchema, eventSectionSchema } from './custom-fields.ts'
import { locationCoordinatesSchema } from './locations.ts'

/** Where an Event is in its lifecycle. Drafts are visible only to their Host and Cohosts. */
export const EVENT_STATUSES = ['Draft', 'Published', 'Cancelled'] as const

export const eventStatusSchema = z.enum(EVENT_STATUSES)

export type EventStatus = z.infer<typeof eventStatusSchema>

/** A date/time with an offset, normalised to UTC. */
export const instantSchema = z.iso.datetime({ offset: true, error: 'Pick a date and time' })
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

/** The Title Fonts an Event's title can be set in. Each is a Google Font the app loads. */
export const TITLE_FONTS = ['Classic', 'Eclectic', 'Fancy', 'Digital', 'Literary', 'Retro', 'Handwritten', 'Bold'] as const

export const titleFontSchema = z.enum(TITLE_FONTS, { error: 'Pick one of the Title Fonts' })

export type TitleFont = z.infer<typeof titleFontSchema>

/** A new Event's Title Font. */
export const DEFAULT_TITLE_FONT: TitleFont = 'Classic'

/** How a Theme fills the Event page's background. */
export const THEME_KINDS = ['solid', 'gradient', 'texture'] as const

export type ThemeKind = (typeof THEME_KINDS)[number]

/** The original background Themes a Host can pick for an Event. */
export const THEMES = [
  { name: 'Midnight', kind: 'solid' },
  { name: 'Blush', kind: 'solid' },
  { name: 'Lemon', kind: 'solid' },
  { name: 'Forest', kind: 'solid' },
  { name: 'Sunset', kind: 'gradient' },
  { name: 'Ocean', kind: 'gradient' },
  { name: 'Aurora', kind: 'gradient' },
  { name: 'Peach', kind: 'gradient' },
  { name: 'Dots', kind: 'texture' },
  { name: 'Stripes', kind: 'texture' },
  { name: 'Grid', kind: 'texture' },
  { name: 'Waves', kind: 'texture' },
] as const satisfies readonly { name: string, kind: ThemeKind }[]

export type Theme = (typeof THEMES)[number]['name']

export const themeSchema = z.enum(THEMES.map((theme) => theme.name) as [Theme, ...Theme[]], { error: 'Pick one of the Themes' })

/** A new Event's Theme. */
export const DEFAULT_THEME: Theme = 'Midnight'

/** The animated overlays an Event page can play, or None. */
export const EFFECTS = ['None', 'Confetti', 'Snow', 'Hearts', 'Sparkles', 'Bubbles', 'Stars'] as const

export const effectSchema = z.enum(EFFECTS, { error: 'Pick one of the Effects' })

export type Effect = z.infer<typeof effectSchema>

/** A new Event's Effect. */
export const DEFAULT_EFFECT: Effect = 'None'

/** An Event's Capacity: its number of Going spots, Plus Ones included, or `null` for Unlimited. */
export const capacitySchema = z.number({ error: 'Capacity must be at least 1, or Unlimited' })
  .int({ error: 'Capacity must be at least 1, or Unlimited' })
  .min(1, { error: 'Capacity must be at least 1, or Unlimited' })
  .nullable()

/** How many Plus Ones each Guest of an Event may bring; 0 turns Plus Ones off. */
export const plusOneLimitSchema = z.number().int({ error: 'The Plus One limit must be 0 or more' })
  .min(0, { error: 'The Plus One limit must be 0 or more' })

/** Whether an Event is reachable only by its link, or discoverable in Explore, Search and Trending. */
export const VISIBILITIES = ['Private', 'Public'] as const

export const visibilitySchema = z.enum(VISIBILITIES, { error: 'Choose Private or Public' })

export type Visibility = z.infer<typeof visibilitySchema>

/** Who may see an Event's Guest List besides its Hosts: every Guest, Going Guests only, or no one. */
export const GUEST_LIST_DISPLAYS = ['All Guests', 'Going only', 'Hosts only'] as const

export const guestListDisplaySchema = z.enum(GUEST_LIST_DISPLAYS, { error: 'Choose All Guests, Going only or Hosts only' })

export type GuestListDisplay = z.infer<typeof guestListDisplaySchema>

/** An Event's Visibility, Guest List Display and whether its address shows only its city until the viewer is Going. */
export const displayAndPrivacySchema = z.object({
  visibility: visibilitySchema,
  guestListDisplay: guestListDisplaySchema,
  isAddressHiddenUntilGoing: z.boolean(),
})

export type DisplayAndPrivacy = z.infer<typeof displayAndPrivacySchema>

/** `PUT /events/:id/display-and-privacy`: a Host's or Cohost's Visibility, Guest List Display and hidden address for the Event. */
export const displayAndPrivacyRequestSchema = displayAndPrivacySchema

export type DisplayAndPrivacyRequest = z.input<typeof displayAndPrivacyRequestSchema>

/** `POST /events`: a new Event, created as a Draft. */
export const createEventRequestSchema = z.object({
  title: z.string().trim().min(1, { error: 'Give your Event a title' }).max(200, { error: 'The title is too long' }),
  startsAt: instantSchema,
  endsAt: instantSchema.optional(),
  timezone: timezoneSchema,
  locationText: optionalTextSchema,
  /** Only when the Host picked a Location Suggestion; a free-text location has none. */
  locationCoordinates: locationCoordinatesSchema.optional(),
  /** The city of the Location Suggestion the Host picked, shown instead of the location while it is hidden until Going. */
  locationCity: optionalTextSchema,
  description: optionalTextSchema,
  titleFont: titleFontSchema.default(DEFAULT_TITLE_FONT),
  theme: themeSchema.default(DEFAULT_THEME),
  effect: effectSchema.default(DEFAULT_EFFECT),
  capacity: capacitySchema.default(null),
  /** Whether a Going RSVP beyond Capacity becomes Waitlisted instead of being turned away. */
  waitlistEnabled: z.boolean().default(false),
  plusOneLimit: plusOneLimitSchema.default(0),
  /** In the order the Event page shows them. */
  customFields: z.array(customFieldSchema).max(MAX_CUSTOM_FIELDS, { error: 'An Event can have at most 20 custom fields' }).default([]),
  /** In the order the Event page shows them. */
  sections: z.array(eventSectionSchema).max(MAX_EVENT_SECTIONS, { error: 'An Event can have at most 20 sections' }).default([]),
  /** Require Guest Approval: an RSVP of Going or Maybe makes the Guest Pending until a Host decides. Off by default. */
  requiresGuestApproval: z.boolean().default(false),
}).refine((event) => event.endsAt === undefined || event.endsAt > event.startsAt, {
  error: 'The end must be after the start',
  path: ['endsAt'],
}).refine((event) => event.locationCoordinates === undefined || event.locationText !== undefined, {
  error: 'Coordinates need a location',
  path: ['locationCoordinates'],
}).refine((event) => event.locationCity === undefined || event.locationText !== undefined, {
  error: 'A city needs a location',
  path: ['locationCity'],
})

export type CreateEventRequest = z.input<typeof createEventRequestSchema>

/** `PUT /events/:id`: a Host's edit of the Event's details. A field left out is cleared, or reset to a new Event's. */
export const updateEventRequestSchema = createEventRequestSchema

export type UpdateEventRequest = z.input<typeof updateEventRequestSchema>

/** The roles that hold host powers on an Event. */
export const EVENT_HOST_ROLES = ['Host', 'Cohost'] as const

export type EventHostRole = (typeof EVENT_HOST_ROLES)[number]

/** The name an Event shows for its Host. Users have no names until profile setup; until then the Host shows as their email's name. */
export const hostDisplayName = (hostEmail: string) => hostEmail.slice(0, hostEmail.indexOf('@'))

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
  /** Only the city (`null` if there is none) while the address is hidden from the viewer until they are Going. */
  locationText: z.string().nullable(),
  /** `null` for a free-text location, and while the address is hidden from the viewer. */
  locationCoordinates: locationCoordinatesSchema.nullable(),
  /** `null` for a free-text location. */
  locationCity: z.string().nullable(),
  description: z.string().nullable(),
  titleFont: titleFontSchema,
  theme: themeSchema,
  effect: effectSchema,
  host: eventHostSchema,
  /** The signed-in viewer's host role on the Event; `null` for Guests and every other viewer. */
  viewerRole: z.enum(EVENT_HOST_ROLES).nullable(),
  /** `null` until the Host picks a Poster or uploads an image. */
  cover: coverSchema.nullable(),
  /** `null` for Unlimited. */
  capacity: capacitySchema,
  waitlistEnabled: z.boolean(),
  plusOneLimit: plusOneLimitSchema,
  /** Whether an RSVP of Going or Maybe makes the Guest Pending until a Host approves or declines it. */
  requiresGuestApproval: z.boolean(),
  /** Whether the Event shows "Date TBD": its Date Poll has no winner yet. `startsAt` and `endsAt` then hold its soonest Date Poll Option. */
  isDateTbd: z.boolean(),
}).extend(displayAndPrivacySchema.shape)

export type Event = z.infer<typeof eventSchema>

/** A Home tab (`GET /home/hosting`, `/home/next-up`, `/home/invites`, `/home/following`, `/home/all`): its Events, soonest first. `GET /home/recently-viewed` lists the most recently viewed first. `GET /home/past` lists the most recent first. */
export const homeEventsResponseSchema = z.object({
  events: z.array(eventSchema),
})

export type HomeEventsResponse = z.infer<typeof homeEventsResponseSchema>

/** The custom URL scheme of the app's share links (ADR-0005). */
export const LINK_SCHEME = 'partiful-clone'

/** The deep link that opens an Event in the app, e.g. `partiful-clone://e/{id}` (ADR-0005). */
export const eventLink = (eventId: string): string => `${LINK_SCHEME}://e/${eventId}`
