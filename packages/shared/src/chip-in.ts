import { z } from 'zod'

/** Whether Guests are asked or expected to Chip In. */
export const CHIP_IN_REQUIREMENTS = ['Optional', 'Required'] as const

export type ChipInRequirement = (typeof CHIP_IN_REQUIREMENTS)[number]

/** The currencies a Chip In can be in, the most common first. All have cents. */
export const CHIP_IN_CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'NZD', 'CHF', 'SEK', 'NOK', 'DKK', 'MXN'] as const

export type ChipInCurrency = (typeof CHIP_IN_CURRENCIES)[number]

/** The apps a Host can give a Chip In Handle on. */
export const CHIP_IN_HANDLE_APPS = ['Venmo', 'Cash App', 'PayPal', 'Revolut'] as const

export type ChipInHandleApp = (typeof CHIP_IN_HANDLE_APPS)[number]

const AMOUNT_MESSAGE = 'Enter an amount like 25 or 12.50'

/** An amount in whole units with up to two decimals, more than zero. */
const amountSchema = z.string({ error: AMOUNT_MESSAGE })
  .regex(/^\d{1,6}(\.\d{1,2})?$/, { error: AMOUNT_MESSAGE })
  .refine((amount) => Number(amount) > 0, { error: AMOUNT_MESSAGE })

const HANDLE_MESSAGE = 'A handle has only letters, digits and - _ . @ $'

/** A Host's username on one of the Chip In Handle apps. */
export const chipInHandleSchema = z.object({
  app: z.enum(CHIP_IN_HANDLE_APPS, { error: 'Pick Venmo, Cash App, PayPal or Revolut' }),
  handle: z.string().trim().regex(/^[\w.@$-]{1,64}$/, { error: HANDLE_MESSAGE }),
})

export type ChipInHandle = z.infer<typeof chipInHandleSchema>

/** An Event's Chip In: the amount each Guest is asked to pay outside the app, its currency and where to pay it. Never verified. */
export const chipInSchema = z.object({
  requirement: z.enum(CHIP_IN_REQUIREMENTS, { error: 'Choose Optional or Required' }),
  /** Whole units with up to two decimals, e.g. `25.00`. */
  amount: amountSchema,
  currency: z.enum(CHIP_IN_CURRENCIES, { error: 'Pick one of the currencies' }),
  /** At most one per app, in the order the Host added them. */
  handles: z.array(chipInHandleSchema)
    .min(1, { error: 'Add at least one handle so Guests know where to pay' })
    .refine((handles) => new Set(handles.map(({ app }) => app)).size === handles.length, { error: 'Add one handle per app' }),
})

export type ChipIn = z.infer<typeof chipInSchema>

/** `PUT /events/:id/chip-in`: a Host's or Cohost's Chip In for the Event, or `null` to turn it off. */
export const chipInRequestSchema = z.object({
  chipIn: chipInSchema.nullable(),
})

export type ChipInRequest = z.input<typeof chipInRequestSchema>

/** `PUT /events/:id/chip-in/paid`: the signed-in Guest sets ("I paid") or clears their Paid Flag. */
export const paidFlagRequestSchema = z.object({
  hasPaid: z.boolean(),
})

export type PaidFlagRequest = z.infer<typeof paidFlagRequestSchema>

/** A Guest who set their Paid Flag, and when. */
export const paidGuestSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  paidAt: z.iso.datetime(),
})

export type PaidGuest = z.infer<typeof paidGuestSchema>

/** `GET /events/:id/chip-in/paid-guests`: the Guests who say they paid the Chip In, earliest first. Hosts and Cohosts only. */
export const paidGuestsSchema = z.object({
  guests: z.array(paidGuestSchema),
})

export type PaidGuests = z.infer<typeof paidGuestsSchema>
