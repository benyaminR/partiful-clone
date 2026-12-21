import { describe, expect, it } from 'vitest'
import { MAX_CONTACT_PHONE_NUMBERS, contactMatchesSchema, contactMatchingRequestSchema, invitePickerSchema } from './contact-matching.ts'

const ada = { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' }
const grace = { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }

const phoneNumbersOf = (phoneNumbers: string[]) => contactMatchingRequestSchema.parse({ phoneNumbers }).phoneNumbers

describe('contactMatchingRequestSchema', () => {
  it('normalises contacts\' phone numbers to E.164', () => {
    expect(phoneNumbersOf(['+1 (212) 555-0101', '+44 (0)20 7946 0958', '0049 30 901820'])).toEqual(['+12125550101', '+442079460958', '+4930901820'])
  })

  it('reads a ten-digit number without a country code as a US or Canadian one', () => {
    expect(phoneNumbersOf(['(212) 555-0102', '1 212 555 0103'])).toEqual(['+12125550102', '+12125550103'])
  })

  it('leaves out numbers that cannot be normalised, and repeats', () => {
    expect(phoneNumbersOf(['911', 'ada', '', '+1 212 555 0101', '212-555-0101'])).toEqual(['+12125550101'])
  })

  it('accepts no phone numbers', () => {
    expect(phoneNumbersOf([])).toEqual([])
  })

  it('rejects more than MAX_CONTACT_PHONE_NUMBERS phone numbers', () => {
    const phoneNumbers = Array.from({ length: MAX_CONTACT_PHONE_NUMBERS + 1 }, (_, index) => `+1212${String(index).padStart(7, '0')}`)
    expect(contactMatchingRequestSchema.safeParse({ phoneNumbers }).success).toBe(false)
    expect(contactMatchingRequestSchema.safeParse({ phoneNumbers: phoneNumbers.slice(1) }).success).toBe(true)
  })

  it('rejects a request without phone numbers', () => {
    expect(contactMatchingRequestSchema.safeParse({}).success).toBe(false)
  })
})

describe('contactMatchesSchema', () => {
  it('accepts Contact Matches, with no phone numbers', () => {
    expect(contactMatchesSchema.parse({ contactMatches: [{ ...ada, phone: '+12125550101' }] })).toEqual({ contactMatches: [ada] })
  })
})

describe('invitePickerSchema', () => {
  it('accepts the Mutuals and Contact Matches left to invite', () => {
    expect(invitePickerSchema.parse({ mutuals: [ada], contactMatches: [grace] })).toEqual({ mutuals: [ada], contactMatches: [grace] })
  })
})
