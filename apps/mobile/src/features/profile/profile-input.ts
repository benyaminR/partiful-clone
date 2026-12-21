import { profileUpdateRequestSchema, type ProfileUpdateRequest } from '@partiful-clone/shared'
import { readInput, type InputReading } from '@/features/auth/auth-input'

/** The profile fields as the User filled them in: a birthday picked on the device, a phone number as typed. */
export interface ProfileInput {
  firstName: string
  lastName: string
  birthday: Date | undefined
  phone: string
}

/** The whole profile to save: names are required, and a blank birthday or phone number removes it. */
export const readProfileInput = ({ firstName, lastName, birthday, phone }: ProfileInput): InputReading<ProfileUpdateRequest> =>
  readInput(profileUpdateRequestSchema, {
    firstName,
    lastName,
    birthday: birthday === undefined ? null : toCalendarDate(birthday),
    phone: phone.trim() === '' ? null : phone,
  })

/** The day `date` falls on in the device's timezone, as `YYYY-MM-DD`. */
function toCalendarDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}
