import { chipInHandleUrl, formatChipInAmount } from './chip-in-handles'

const chipIn = { amount: '25.00', currency: 'EUR' } as const

describe('chipInHandleUrl', () => {
  it('opens a Venmo profile, without the @', () => {
    expect(chipInHandleUrl({ app: 'Venmo', handle: '@ada-l' }, chipIn)).toBe('https://venmo.com/u/ada-l')
  })

  it('opens a Cash App $cashtag, whether or not the Host typed the $', () => {
    expect(chipInHandleUrl({ app: 'Cash App', handle: '$adal' }, chipIn)).toBe('https://cash.app/$adal')
    expect(chipInHandleUrl({ app: 'Cash App', handle: 'adal' }, chipIn)).toBe('https://cash.app/$adal')
  })

  it('opens PayPal.me with the Chip In amount and currency filled in', () => {
    expect(chipInHandleUrl({ app: 'PayPal', handle: 'adalovelace' }, chipIn)).toBe('https://paypal.me/adalovelace/25.00EUR')
  })

  it('opens a Revolut.me profile', () => {
    expect(chipInHandleUrl({ app: 'Revolut', handle: '@adal' }, chipIn)).toBe('https://revolut.me/adal')
  })
})

describe('formatChipInAmount', () => {
  it('shows the amount with its currency symbol', () => {
    expect(formatChipInAmount({ amount: '25.00', currency: 'USD' })).toBe('$25.00')
    expect(formatChipInAmount({ amount: '12.50', currency: 'EUR' })).toBe('€12.50')
    expect(formatChipInAmount({ amount: '8.00', currency: 'GBP' })).toBe('£8.00')
  })

  it('tells dollars apart by country', () => {
    expect(formatChipInAmount({ amount: '10.00', currency: 'CAD' })).toBe('CA$10.00')
    expect(formatChipInAmount({ amount: '10.00', currency: 'AUD' })).toBe('A$10.00')
  })
})
