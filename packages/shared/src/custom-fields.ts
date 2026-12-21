import { z } from 'zod'

/** The icons a Host can give a Custom Field from the icon picker. The app draws each one. */
export const CUSTOM_FIELD_ICONS = [
  'link', 'music', 'gift', 'shirt', 'utensils', 'drink', 'cake', 'car', 'parking', 'pin', 'camera', 'star', 'heart', 'info', 'gamepad', 'sparkles',
] as const

export const customFieldIconSchema = z.enum(CUSTOM_FIELD_ICONS, { error: 'Pick one of the icons' })

export type CustomFieldIcon = z.infer<typeof customFieldIconSchema>

/** An optional `http(s)` link: trimmed, and left out when blank. */
const optionalUrlSchema = z.string().trim().optional()
  .transform((url) => (url === '' ? undefined : url))
  .pipe(z.url({ protocol: /^https?$/, error: 'Enter a link that starts with http:// or https://' }).max(2000).optional())

/** A Custom Field as a Host sends it: a line of text with an icon from the icon picker and an optional URL. */
export const customFieldSchema = z.object({
  label: z.string().trim().min(1, { error: 'Give your custom field some text' }).max(200, { error: 'The custom field\'s text is too long' }),
  icon: customFieldIconSchema,
  url: optionalUrlSchema,
})

export type CustomFieldRequest = z.input<typeof customFieldSchema>

/** A Custom Field as the Event page shows it. */
export const customFieldResponseSchema = z.object({
  label: z.string(),
  icon: customFieldIconSchema,
  url: z.string().nullable(),
})

export type CustomField = z.infer<typeof customFieldResponseSchema>

/** The Quick Chips of the Event editor: each adds a preset Custom Field the Host then fills in. */
export const QUICK_CHIPS = [
  { label: 'Link', icon: 'link' },
  { label: 'Playlist', icon: 'music' },
  { label: 'Registry', icon: 'gift' },
  { label: 'Dress code', icon: 'shirt' },
  { label: 'Food situation', icon: 'utensils' },
] as const satisfies readonly { label: string, icon: CustomFieldIcon }[]

export type QuickChip = (typeof QUICK_CHIPS)[number]

/** An Event Section: a titled piece of extra text under the Event's description. */
export const eventSectionSchema = z.object({
  title: z.string().trim().min(1, { error: 'Give your section a title' }).max(200, { error: 'The section\'s title is too long' }),
  body: z.string().trim().max(10_000, { error: 'The section is too long' }),
})

export type EventSection = z.infer<typeof eventSectionSchema>

/** Most Custom Fields and Event Sections one Event can have. */
export const MAX_CUSTOM_FIELDS = 20
export const MAX_EVENT_SECTIONS = 20
