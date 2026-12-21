import { z } from 'zod'
import { mutualSchema } from './mutuals.ts'
import { E164, withoutPhoneSeparators } from './profile.ts'

/** The most device contacts' phone numbers one Contact Matching takes. */
export const MAX_CONTACT_PHONE_NUMBERS = 5000

/**
 * A device contact's phone number normalised to E.164, or `undefined` if it cannot be. A number without a country code
 * is read as a US or Canadian one when it has ten digits (or eleven starting with 1).
 */
export function contactPhoneNumberToE164(phoneNumber: string): string | undefined {
  const written = withoutPhoneSeparators(phoneNumber)
  const e164 = written.startsWith('+') ? written
    : /^\d{10}$/.test(written) ? `+1${written}`
      : /^1\d{10}$/.test(written) ? `+${written}`
        : written
  return E164.test(e164) ? e164 : undefined
}

/**
 * `PUT /me/contact-matches`: the phone numbers of the signed-in User's device contacts, as written on the device.
 * They are normalised to E.164 before matching; those that cannot be are left out. At most
 * `MAX_CONTACT_PHONE_NUMBERS` are taken.
 */
export const contactMatchingRequestSchema = z.object({
  phoneNumbers: z.array(z.string()).max(MAX_CONTACT_PHONE_NUMBERS).transform((phoneNumbers) => [
    ...new Set(phoneNumbers.map(contactPhoneNumberToE164).filter((phoneNumber) => phoneNumber !== undefined)),
  ]),
})

export type ContactMatchingRequest = z.input<typeof contactMatchingRequestSchema>

/** A User found by Contact Matching. Their phone number is never given. */
export const contactMatchSchema = mutualSchema

export type ContactMatch = z.infer<typeof contactMatchSchema>

/** `PUT /me/contact-matches`: the signed-in User's Contact Matches, by display name. */
export const contactMatchesSchema = z.object({
  contactMatches: z.array(contactMatchSchema),
})

export type ContactMatches = z.infer<typeof contactMatchesSchema>

/**
 * `GET /events/:id/mutuals`: the Invite Picker, the signed-in User's Mutuals and Contact Matches who are not yet the
 * Event's Host, a Cohost or a Guest, by display name. A Contact Match who is also a Mutual is listed only as a Mutual.
 */
export const invitePickerSchema = z.object({
  mutuals: z.array(mutualSchema),
  contactMatches: z.array(contactMatchSchema),
})

export type InvitePicker = z.infer<typeof invitePickerSchema>
