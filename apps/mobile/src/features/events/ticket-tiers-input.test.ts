import { emptyTicketTierInput, readTicketTiersInput, toTicketTiersInput } from './ticket-tiers-input'

const tierId = '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

describe('readTicketTiersInput', () => {
  it('reads each Ticket Tier\'s price into cents and its quantity into a number', () => {
    expect(readTicketTiersInput([{ name: 'General admission', price: '25', currency: 'USD', quantity: '100' }, { id: tierId, name: 'VIP', price: '79.99', currency: 'EUR', quantity: '5' }]))
      .toEqual({
        isValid: true,
        request: { ticketTiers: [
          { name: 'General admission', priceCents: 2500, currency: 'USD', quantity: 100 },
          { id: tierId, name: 'VIP', priceCents: 7999, currency: 'EUR', quantity: 5 },
        ] },
      })
  })

  it('reads a blank price as free', () => {
    expect(readTicketTiersInput([{ name: 'Door', price: ' ', currency: 'USD', quantity: '10' }])).toMatchObject({ request: { ticketTiers: [{ priceCents: 0 }] } })
  })

  it('reads a price with one decimal', () => {
    expect(readTicketTiersInput([{ name: 'Door', price: '7.5', currency: 'USD', quantity: '10' }])).toMatchObject({ request: { ticketTiers: [{ priceCents: 750 }] } })
  })

  it.each(['abc', '1.999', '-5'])('rejects the price %j', (price) => {
    expect(readTicketTiersInput([{ name: 'Door', price, currency: 'USD', quantity: '10' }]))
      .toEqual({ isValid: false, message: 'Enter the price like 25 or 25.00' })
  })

  it.each(['', 'ten', '2.5'])('rejects the quantity %j', (quantity) => {
    expect(readTicketTiersInput([{ name: 'Door', price: '5', currency: 'USD', quantity }]))
      .toEqual({ isValid: false, message: 'A Ticket Tier needs at least 1 Ticket' })
  })

  it('gives the contract\'s message for a Ticket Tier without a name', () => {
    expect(readTicketTiersInput([{ name: '', price: '5', currency: 'USD', quantity: '10' }])).toEqual({ isValid: false, message: 'Name the Ticket Tier' })
  })

  it('reads no Ticket Tiers, which makes the Event not ticketed', () => {
    expect(readTicketTiersInput([])).toEqual({ isValid: true, request: { ticketTiers: [] } })
  })
})

describe('toTicketTiersInput', () => {
  it('fills the fields with the Event\'s Ticket Tiers, keeping their ids', () => {
    expect(toTicketTiersInput([{ id: tierId, name: 'VIP', priceCents: 7999, currency: 'EUR', quantity: 5, ticketsLeft: 2 }]))
      .toEqual([{ id: tierId, name: 'VIP', price: '79.99', currency: 'EUR', quantity: '5' }])
  })

  it('shows a free Ticket Tier\'s price as 0', () => {
    expect(toTicketTiersInput([{ id: tierId, name: 'Door', priceCents: 0, currency: 'USD', quantity: 5, ticketsLeft: 5 }])[0]?.price).toBe('0')
  })
})

describe('emptyTicketTierInput', () => {
  it('starts a new Ticket Tier in USD with nothing filled in', () => {
    expect(emptyTicketTierInput()).toEqual({ name: '', price: '', currency: 'USD', quantity: '' })
  })
})
