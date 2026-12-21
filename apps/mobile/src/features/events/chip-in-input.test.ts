import type { ChipIn } from '@partiful-clone/shared'
import { readChipInInput, toChipInInput, type ChipInInput } from './chip-in-input'

const filled: ChipInInput = {
  hasChipIn: true,
  requirement: 'Required',
  amount: ' 25 ',
  currency: 'GBP',
  handles: { 'Venmo': '', 'Cash App': '$ada', 'PayPal': ' adalovelace ', 'Revolut': '' },
}

describe('readChipInInput', () => {
  it('sends the Chip In with the handles the Host filled in, in app order', () => {
    expect(readChipInInput(filled)).toEqual({
      isValid: true,
      request: {
        chipIn: {
          requirement: 'Required', amount: '25', currency: 'GBP',
          handles: [{ app: 'Cash App', handle: '$ada' }, { app: 'PayPal', handle: 'adalovelace' }],
        },
      },
    })
  })

  it('turns the Chip In off when the toggle is off, whatever the fields hold', () => {
    expect(readChipInInput({ ...filled, hasChipIn: false, amount: 'nonsense' })).toEqual({ isValid: true, request: { chipIn: null } })
  })

  it('asks for a valid amount', () => {
    expect(readChipInInput({ ...filled, amount: '0' })).toEqual({ isValid: false, message: 'Enter an amount like 25 or 12.50' })
  })

  it('asks for at least one handle', () => {
    const handles = { 'Venmo': ' ', 'Cash App': '', 'PayPal': '', 'Revolut': '' }
    expect(readChipInInput({ ...filled, handles })).toEqual({ isValid: false, message: 'Add at least one handle so Guests know where to pay' })
  })
})

describe('toChipInInput', () => {
  it('fills the fields with the Event\'s Chip In', () => {
    const chipIn: ChipIn = { requirement: 'Optional', amount: '12.50', currency: 'EUR', handles: [{ app: 'Revolut', handle: 'ada' }] }
    expect(toChipInInput(chipIn)).toEqual({
      hasChipIn: true,
      requirement: 'Optional',
      amount: '12.50',
      currency: 'EUR',
      handles: { 'Venmo': '', 'Cash App': '', 'PayPal': '', 'Revolut': 'ada' },
    })
  })

  it('starts an Event without a Chip In with the toggle off, Optional, in USD', () => {
    expect(toChipInInput(null)).toEqual({
      hasChipIn: false,
      requirement: 'Optional',
      amount: '',
      currency: 'USD',
      handles: { 'Venmo': '', 'Cash App': '', 'PayPal': '', 'Revolut': '' },
    })
  })
})
