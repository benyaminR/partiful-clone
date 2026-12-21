import { z } from 'zod'

/** The currencies a Ticket Tier can be priced in. */
export const TICKET_CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD'] as const

export const ticketCurrencySchema = z.enum(TICKET_CURRENCIES, { error: 'Pick one of the currencies' })

export type TicketCurrency = z.infer<typeof ticketCurrencySchema>

/** The most Tickets one mock checkout buys. */
export const MAX_TICKETS_PER_CHECKOUT = 10

/** A Ticket Tier as a Host or Cohost defines it in Tickets. A Ticket Tier the Event already has keeps its `id`. */
export const ticketTierRequestSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, { error: 'Name the Ticket Tier' }).max(60, { error: 'The Ticket Tier\'s name is too long' }),
  /** In cents of `currency`; 0 for a free Ticket Tier. */
  priceCents: z.number().int({ error: 'The price can\'t be negative' }).min(0, { error: 'The price can\'t be negative' }),
  currency: ticketCurrencySchema,
  /** How many Tickets the Ticket Tier has in all, sold ones included. */
  quantity: z.number().int({ error: 'A Ticket Tier needs at least 1 Ticket' }).min(1, { error: 'A Ticket Tier needs at least 1 Ticket' }),
})

export type TicketTierRequest = z.input<typeof ticketTierRequestSchema>

/** `PUT /events/:id/ticket-tiers`: every Ticket Tier of the Event, in the order the Host put them. None makes it not ticketed. */
export const ticketTiersRequestSchema = z.object({
  ticketTiers: z.array(ticketTierRequestSchema).max(10, { error: 'An Event can have up to 10 Ticket Tiers' }),
})

export type TicketTiersRequest = z.input<typeof ticketTiersRequestSchema>

/** A Ticket Tier as the Event page shows it, with the Tickets it has left. */
export const ticketTierSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  priceCents: z.number().int().nonnegative(),
  currency: ticketCurrencySchema,
  quantity: z.number().int().positive(),
  /** 0 once the Ticket Tier is sold out. */
  ticketsLeft: z.number().int().nonnegative(),
})

export type TicketTier = z.infer<typeof ticketTierSchema>

/** `POST /events/:id/tickets`: the mock checkout of `quantity` Tickets of a Ticket Tier, which always succeeds (ADR-0003). */
export const ticketCheckoutRequestSchema = z.object({
  ticketTierId: z.uuid({ error: 'Choose a Ticket Tier' }),
  quantity: z.number().int({ error: 'Buy at least 1 Ticket' }).min(1, { error: 'Buy at least 1 Ticket' })
    .max(MAX_TICKETS_PER_CHECKOUT, { error: `Buy up to ${MAX_TICKETS_PER_CHECKOUT} Tickets at once` }),
})

export type TicketCheckoutRequest = z.infer<typeof ticketCheckoutRequestSchema>

/** A Ticket Tier's price, e.g. `$25.00`, or `Free`. */
export const formatTicketPrice = (priceCents: number, currency: TicketCurrency): string =>
  priceCents === 0 ? 'Free' : new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(priceCents / 100)
