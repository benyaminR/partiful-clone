import { readProfileInput } from './profile-input'

const filled = { firstName: 'Ada', lastName: 'Lovelace', birthday: undefined, phone: '' }

describe('readProfileInput', () => {
  it('requires a first name', () => {
    expect(readProfileInput({ ...filled, firstName: ' ' })).toEqual({ isValid: false, message: 'Enter your first name' })
  })

  it('requires a last name', () => {
    expect(readProfileInput({ ...filled, lastName: '' })).toEqual({ isValid: false, message: 'Enter your last name' })
  })

  it('sends no birthday and no phone number as null, so they are removed', () => {
    expect(readProfileInput(filled)).toEqual({
      isValid: true, request: { firstName: 'Ada', lastName: 'Lovelace', birthday: null, phone: null },
    })
  })

  it('sends the birthday picked on the device as its calendar date', () => {
    const input = readProfileInput({ ...filled, birthday: new Date(1990, 2, 14, 23, 30) })

    expect(input).toMatchObject({ isValid: true, request: { birthday: '1990-03-14' } })
  })

  it('normalises the phone number to E.164', () => {
    expect(readProfileInput({ ...filled, phone: '+44 20 7946 0958' })).toMatchObject({ isValid: true, request: { phone: '+442079460958' } })
  })

  it('explains a phone number without a country code', () => {
    expect(readProfileInput({ ...filled, phone: '7946 0958' }))
      .toEqual({ isValid: false, message: 'Enter your phone number with its country code, e.g. +1 212 555 0100' })
  })
})
