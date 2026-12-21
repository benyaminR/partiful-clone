import { contactsPhoneNumbers } from './contacts-phone-numbers'

describe('contactsPhoneNumbers', () => {
  it('gives every phone number of every contact, as written on the device', () => {
    const contacts = [
      { phoneNumbers: [{ label: 'mobile', number: '(212) 555-0102' }, { label: 'work', number: '+1 212 555 0199' }] },
      { phoneNumbers: [{ label: 'home', number: '+44 20 7946 0958' }] },
    ]

    expect(contactsPhoneNumbers(contacts)).toEqual(['(212) 555-0102', '+1 212 555 0199', '+44 20 7946 0958'])
  })

  it('skips contacts without phone numbers, and phone numbers without a number', () => {
    expect(contactsPhoneNumbers([{}, { phoneNumbers: [{ label: 'mobile' }] }])).toEqual([])
  })
})
