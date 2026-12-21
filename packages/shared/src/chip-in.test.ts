import { describe, expect, it } from 'vitest'
import { CHIP_IN_CURRENCIES, CHIP_IN_HANDLE_APPS, chipInRequestSchema, chipInSchema, paidFlagRequestSchema, paidGuestsSchema } from './chip-in.ts'

const chipIn = {
  requirement: 'Required',
  amount: '25.00',
  currency: 'USD',
  handles: [{ app: 'Venmo', handle: '@ada-l' }, { app: 'Cash App', handle: '$adal' }],
}

describe('chipInSchema', () => {
  it('accepts an Optional or Required amount in a currency with the Host\'s Chip In Handles', () => {
    expect(chipInSchema.parse(chipIn)).toEqual(chipIn)
    expect(chipInSchema.safeParse({ ...chipIn, requirement: 'Optional' }).success).toBe(true)
  })
})

describe('CHIP_IN_CURRENCIES', () => {
  it('offers USD, EUR, GBP, CAD and AUD first', () => {
    expect(CHIP_IN_CURRENCIES.slice(0, 5)).toEqual(['USD', 'EUR', 'GBP', 'CAD', 'AUD'])
  })
})

describe('CHIP_IN_HANDLE_APPS', () => {
  it('is Venmo, Cash App, PayPal and Revolut', () => {
    expect(CHIP_IN_HANDLE_APPS).toEqual(['Venmo', 'Cash App', 'PayPal', 'Revolut'])
  })
})

describe('chipInRequestSchema', () => {
  it('accepts a Chip In, trimming its handles', () => {
    const request = { chipIn: { ...chipIn, handles: [{ app: 'PayPal', handle: '  adalovelace ' }] } }

    expect(chipInRequestSchema.parse(request)).toEqual({ chipIn: { ...chipIn, handles: [{ app: 'PayPal', handle: 'adalovelace' }] } })
  })

  it('accepts no Chip In, which turns it off', () => {
    expect(chipInRequestSchema.parse({ chipIn: null })).toEqual({ chipIn: null })
  })

  it('accepts whole amounts and amounts with cents', () => {
    expect(chipInRequestSchema.safeParse({ chipIn: { ...chipIn, amount: '10' } }).success).toBe(true)
    expect(chipInRequestSchema.safeParse({ chipIn: { ...chipIn, amount: '12.5' } }).success).toBe(true)
  })

  it('rejects an amount that is zero, negative, not a number or finer than cents', () => {
    for (const amount of ['0', '0.00', '-5', 'ten', '1.234', '']) {
      const answer = chipInRequestSchema.safeParse({ chipIn: { ...chipIn, amount } })
      expect(answer.success, amount).toBe(false)
      expect(answer.error?.issues[0]?.message).toBe('Enter an amount like 25 or 12.50')
    }
  })

  it('rejects a currency not on the list', () => {
    const answer = chipInRequestSchema.safeParse({ chipIn: { ...chipIn, currency: 'XYZ' } })

    expect(answer.error?.issues[0]?.message).toBe('Pick one of the currencies')
  })

  it('rejects a Chip In without any Chip In Handle', () => {
    const answer = chipInRequestSchema.safeParse({ chipIn: { ...chipIn, handles: [] } })

    expect(answer.error?.issues[0]?.message).toBe('Add at least one handle so Guests know where to pay')
  })

  it('rejects two handles for the same app', () => {
    const answer = chipInRequestSchema.safeParse({ chipIn: { ...chipIn, handles: [{ app: 'Venmo', handle: 'a' }, { app: 'Venmo', handle: 'b' }] } })

    expect(answer.error?.issues[0]?.message).toBe('Add one handle per app')
  })

  it('rejects a blank handle or one with spaces or slashes', () => {
    for (const handle of ['   ', 'ada lovelace', 'ada/../x']) {
      const answer = chipInRequestSchema.safeParse({ chipIn: { ...chipIn, handles: [{ app: 'Venmo', handle }] } })
      expect(answer.error?.issues[0]?.message, handle).toBe('A handle has only letters, digits and - _ . @ $')
    }
  })
})

describe('paidFlagRequestSchema', () => {
  it('sets or clears the viewer\'s Paid Flag', () => {
    expect(paidFlagRequestSchema.parse({ hasPaid: true })).toEqual({ hasPaid: true })
    expect(paidFlagRequestSchema.safeParse({ hasPaid: 'yes' }).success).toBe(false)
  })
})

describe('paidGuestsSchema', () => {
  it('accepts the Guests who set their Paid Flag and when', () => {
    const paidGuests = { guests: [{ id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace', paidAt: '2026-12-01T10:00:00.000Z' }] }

    expect(paidGuestsSchema.parse(paidGuests)).toEqual(paidGuests)
  })
})
