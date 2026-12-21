import { ticketTiersRequestSchema, type TicketCurrency, type TicketTier, type TicketTiersRequest } from '@partiful-clone/shared'
import type { InputReading } from '@/features/auth/auth-input'

/** What a Ticket Tier's fields in the Tickets editor hold. A Ticket Tier the Event already has keeps its `id`. */
export interface TicketTierInput {
  id?: string
  name: string
  /** E.g. `25` or `25.00`; blank for free. */
  price: string
  currency: TicketCurrency
  quantity: string
}

const PRICE = /^(\d+)(?:\.(\d{1,2}))?$/
const WHOLE_NUMBER = /^\d+$/

/** The Tickets editor's fields checked against the API's contract: the request to send, or the first problem to show. */
export function readTicketTiersInput(inputs: readonly TicketTierInput[]): InputReading<TicketTiersRequest> {
  const ticketTiers = []
  for (const { id, name, price, currency, quantity } of inputs) {
    const priceCents = readPriceCents(price)
    if (priceCents === undefined) return { isValid: false, message: 'Enter the price like 25 or 25.00' }
    const trimmedQuantity = quantity.trim()
    if (!WHOLE_NUMBER.test(trimmedQuantity)) return { isValid: false, message: 'A Ticket Tier needs at least 1 Ticket' }
    ticketTiers.push({ ...(id === undefined ? {} : { id }), name, priceCents, currency, quantity: Number(trimmedQuantity) })
  }

  const parsed = ticketTiersRequestSchema.safeParse({ ticketTiers })
  if (!parsed.success) return { isValid: false, message: parsed.error.issues[0]?.message ?? 'Check your Ticket Tiers' }
  return { isValid: true, request: parsed.data }
}

/** A price typed as `25`, `7.5` or `25.00` in cents; a blank one is free. */
function readPriceCents(price: string): number | undefined {
  const trimmed = price.trim()
  if (trimmed === '') return 0
  const match = PRICE.exec(trimmed)
  if (match === null) return undefined
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

/** The fields filled with the Event's Ticket Tiers, so a Host can change them. */
export const toTicketTiersInput = (ticketTiers: readonly TicketTier[]): TicketTierInput[] =>
  ticketTiers.map(({ id, name, priceCents, currency, quantity }) => ({
    id,
    name,
    price: priceCents === 0 ? '0' : (priceCents / 100).toFixed(2),
    currency,
    quantity: String(quantity),
  }))

/** The fields of a Ticket Tier the Host just added. */
export const emptyTicketTierInput = (): TicketTierInput => ({ name: '', price: '', currency: 'USD', quantity: '' })
