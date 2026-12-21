import { describe, expect, it } from 'vitest'
import { MAX_TICKETS_PER_CHECKOUT, TICKET_CURRENCIES, formatTicketPrice, ticketCheckoutRequestSchema, ticketTierSchema, ticketTiersRequestSchema } from './tickets.ts'

const tierId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

describe('TICKET_CURRENCIES', () => {
  it('lists USD, EUR, GBP, CAD and AUD', () => {
    expect(TICKET_CURRENCIES).toEqual(['USD', 'EUR', 'GBP', 'CAD', 'AUD'])
  })
})

describe('ticketTiersRequestSchema', () => {
  const generalAdmission = { name: 'General admission', priceCents: 2500, currency: 'USD', quantity: 100 }

  it('accepts Ticket Tiers with a name, price, currency and quantity', () => {
    expect(ticketTiersRequestSchema.parse({ ticketTiers: [generalAdmission] })).toEqual({ ticketTiers: [generalAdmission] })
  })

  it('accepts no Ticket Tiers, which makes the Event not ticketed', () => {
    expect(ticketTiersRequestSchema.parse({ ticketTiers: [] })).toEqual({ ticketTiers: [] })
  })

  it('keeps the id of a Ticket Tier the Event already has, and trims its name', () => {
    expect(ticketTiersRequestSchema.parse({ ticketTiers: [{ ...generalAdmission, id: tierId, name: '  VIP  ' }] }).ticketTiers[0])
      .toEqual({ ...generalAdmission, id: tierId, name: 'VIP' })
  })

  it('accepts a free Ticket Tier', () => {
    expect(ticketTiersRequestSchema.safeParse({ ticketTiers: [{ ...generalAdmission, priceCents: 0 }] }).success).toBe(true)
  })

  it.each([
    [{ name: ' ' }, 'Name the Ticket Tier'],
    [{ priceCents: -1 }, 'The price can\'t be negative'],
    [{ priceCents: 10.5 }, 'The price can\'t be negative'],
    [{ currency: 'JPY' }, 'Pick one of the currencies'],
    [{ quantity: 0 }, 'A Ticket Tier needs at least 1 Ticket'],
    [{ quantity: 1.5 }, 'A Ticket Tier needs at least 1 Ticket'],
  ])('rejects a Ticket Tier with %j', (change, message) => {
    expect(ticketTiersRequestSchema.safeParse({ ticketTiers: [{ ...generalAdmission, ...change }] }).error?.issues[0]?.message).toBe(message)
  })
})

describe('ticketTierSchema', () => {
  it('accepts a Ticket Tier with the Tickets it has left', () => {
    const tier = { id: tierId, name: 'VIP', priceCents: 5000, currency: 'EUR', quantity: 10, ticketsLeft: 0 }

    expect(ticketTierSchema.parse(tier)).toEqual(tier)
  })
})

describe('ticketCheckoutRequestSchema', () => {
  it('accepts a Ticket Tier and how many Tickets to buy', () => {
    expect(ticketCheckoutRequestSchema.parse({ ticketTierId: tierId, quantity: 2 })).toEqual({ ticketTierId: tierId, quantity: 2 })
  })

  it('buys up to 10 Tickets at once', () => {
    expect(MAX_TICKETS_PER_CHECKOUT).toBe(10)
    expect(ticketCheckoutRequestSchema.safeParse({ ticketTierId: tierId, quantity: 10 }).success).toBe(true)
    expect(ticketCheckoutRequestSchema.safeParse({ ticketTierId: tierId, quantity: 11 }).error?.issues[0]?.message).toBe('Buy up to 10 Tickets at once')
  })

  it.each([0, -1, 1.5])('rejects buying %j Tickets', (quantity) => {
    expect(ticketCheckoutRequestSchema.safeParse({ ticketTierId: tierId, quantity }).error?.issues[0]?.message).toBe('Buy at least 1 Ticket')
  })

  it('rejects a checkout without a Ticket Tier', () => {
    expect(ticketCheckoutRequestSchema.safeParse({ quantity: 1 }).error?.issues[0]?.message).toBe('Choose a Ticket Tier')
  })
})

describe('formatTicketPrice', () => {
  it.each([
    [2500, 'USD', '$25.00'],
    [1999, 'EUR', '€19.99'],
    [500, 'GBP', '£5.00'],
    [1000, 'CAD', 'CA$10.00'],
    [1000, 'AUD', 'A$10.00'],
  ] as const)('shows %i cents of %s as %s', (priceCents, currency, shown) => {
    expect(formatTicketPrice(priceCents, currency)).toBe(shown)
  })

  it('shows a price of 0 as Free', () => {
    expect(formatTicketPrice(0, 'USD')).toBe('Free')
  })
})
