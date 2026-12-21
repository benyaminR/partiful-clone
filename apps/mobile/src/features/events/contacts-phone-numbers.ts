import type { PhoneNumber } from 'expo-contacts'

/** Every phone number of the device contacts, as written on the device, for Contact Matching to normalise. */
export const contactsPhoneNumbers = (contacts: { phoneNumbers?: Pick<PhoneNumber, 'label' | 'number'>[] }[]): string[] =>
  contacts.flatMap(({ phoneNumbers = [] }) => phoneNumbers.flatMap(({ number }) => (number === undefined ? [] : [number])))
