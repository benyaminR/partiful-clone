import { getTicketsLabel, isTicketed, maxTicketsToBuy, stepTicketQuantity } from './get-tickets'

const tier = { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', name: 'VIP', priceCents: 8000, currency: 'USD', quantity: 50, ticketsLeft: 50 } as const

describe('isTicketed', () => {
  it('is ticketed once it has a Ticket Tier', () => {
    expect(isTicketed({ ticketTiers: [tier] })).toBe(true)
  })

  it('is not ticketed without Ticket Tiers', () => {
    expect(isTicketed({ ticketTiers: [] })).toBe(false)
  })
})

describe('maxTicketsToBuy', () => {
  it('buys up to 10 Tickets at once', () => {
    expect(maxTicketsToBuy(tier)).toBe(10)
  })

  it('buys no more than the Ticket Tier has left', () => {
    expect(maxTicketsToBuy({ ...tier, ticketsLeft: 3 })).toBe(3)
  })

  it('buys none of a sold-out Ticket Tier', () => {
    expect(maxTicketsToBuy({ ...tier, ticketsLeft: 0 })).toBe(0)
  })
})

describe('stepTicketQuantity', () => {
  it('adds and removes a Ticket', () => {
    expect(stepTicketQuantity(2, 1, tier)).toBe(3)
    expect(stepTicketQuantity(2, -1, tier)).toBe(1)
  })

  it('never goes below 1 Ticket', () => {
    expect(stepTicketQuantity(1, -1, tier)).toBe(1)
  })

  it('stops at the Tickets the Ticket Tier has left', () => {
    expect(stepTicketQuantity(3, 1, { ...tier, ticketsLeft: 3 })).toBe(3)
  })

  it('brings the quantity down when another Ticket Tier has fewer left', () => {
    expect(stepTicketQuantity(5, 0, { ...tier, ticketsLeft: 2 })).toBe(2)
  })
})

describe('getTicketsLabel', () => {
  it('says Get tickets to a viewer who holds none', () => {
    expect(getTicketsLabel({ viewerTicketCount: 0 })).toBe('Get tickets')
  })

  it('counts the Tickets the viewer holds', () => {
    expect(getTicketsLabel({ viewerTicketCount: 1 })).toBe('You have 1 Ticket · Get more')
    expect(getTicketsLabel({ viewerTicketCount: 3 })).toBe('You have 3 Tickets · Get more')
  })
})
