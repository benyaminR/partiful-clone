import { z } from 'zod'
import { LINK_SCHEME, eventSchema } from './events.ts'

/** The deep link that opens a User's profile in the app, e.g. `partiful-clone://u/{id}` (ADR-0005). */
export const profileLink = (userId: string): string => `${LINK_SCHEME}://u/${userId}`

/** The longest first or last name a User may have. */
export const MAX_NAME_LENGTH = 60

/** Separators typed inside phone numbers, dropped before checking the digits. */
const PHONE_SEPARATORS = /[\s().-]/g

/** A national trunk prefix written after the country code, as in `+44 (0)20`; E.164 has no place for it. */
const TRUNK_PREFIX = /\(0\)/g

/** A phone number in E.164: `+` and up to 15 digits. */
export const E164 = /^\+[1-9]\d{6,14}$/

/** A phone number as written, without its separators and trunk prefix, and with a leading `00` read as `+`. */
export const withoutPhoneSeparators = (phone: string): string =>
  phone.replace(TRUNK_PREFIX, '').replace(PHONE_SEPARATORS, '').replace(/^00/, '+')

/** A phone number in any common writing, normalised to E.164 (`+` and up to 15 digits). */
const phoneSchema = z.string()
  .transform(withoutPhoneSeparators)
  .pipe(z.string().regex(E164, { error: 'Enter your phone number with its country code, e.g. +1 212 555 0100' }))

const INVALID_BIRTHDAY = 'Enter a valid birthday'

/** A birthday as an ISO calendar date, `YYYY-MM-DD`, no later than today. */
const birthdaySchema = z.iso.date({ error: INVALID_BIRTHDAY })
  .refine((birthday) => birthday <= new Date().toISOString().slice(0, 10), { error: INVALID_BIRTHDAY })

/** `PATCH /me/profile`: the profile fields to change. */
export const profileUpdateRequestSchema = z.object({
  firstName: z.string().trim().min(1, { error: 'Enter your first name' }).max(MAX_NAME_LENGTH).optional(),
  lastName: z.string().trim().min(1, { error: 'Enter your last name' }).max(MAX_NAME_LENGTH).optional(),
  birthday: birthdaySchema.nullable().optional(),
  phone: phoneSchema.nullable().optional(),
})

export type ProfileUpdateRequest = z.infer<typeof profileUpdateRequestSchema>

/** `GET /me/profile`: the signed-in User's own profile, birthday year and phone number included. */
export const ownProfileSchema = z.object({
  id: z.uuid(),
  email: z.email(),
  /** Null until the User sets up their profile after sign up. */
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  /** The photo's path on the API, e.g. `/avatars/<key>`; null when the User has none. */
  avatarUrl: z.string().nullable(),
  birthday: z.iso.date().nullable(),
  phone: z.string().nullable(),
  joinedAt: z.iso.datetime(),
})

export type OwnProfile = z.infer<typeof ownProfileSchema>

/** The month and day of a birthday: all another User may know of it. The year stays private. */
export const birthdayMonthDaySchema = z.object({
  month: z.int().min(1).max(12),
  day: z.int().min(1).max(31),
})

export type BirthdayMonthDay = z.infer<typeof birthdayMonthDaySchema>

/**
 * `GET /users/:id`: a User's profile as other Users see it, with no birthday year, phone number or email, its
 * Followers and whether the viewer Blocks them. `PUT` and `DELETE /users/:id/follow` answer it too, after the viewer Follows
 * or unfollows the User. A User who Blocks the viewer has no profile for them.
 */
export const userProfileSchema = z.object({
  id: z.uuid(),
  firstName: z.string().nullable(),
  lastName: z.string().nullable(),
  avatarUrl: z.string().nullable(),
  birthday: birthdayMonthDaySchema.nullable(),
  joinedAt: z.iso.datetime(),
  /** The User's Profile Link. */
  link: z.string(),
  /** How many Followers the User has. */
  followerCount: z.int().nonnegative(),
  /** How many Users the User Follows. */
  followingCount: z.int().nonnegative(),
  /** Whether the viewer Follows the User. */
  viewerFollows: z.boolean(),
  /** Whether the viewer Blocks the User. */
  viewerBlocks: z.boolean(),
})

export type UserProfile = z.infer<typeof userProfileSchema>

/** `GET /users/:id/events`: the upcoming Public Events a User hosts, soonest first, shown on their profile. Never a Private Event. */
export const upcomingPublicEventsSchema = z.object({
  events: z.array(eventSchema),
})

export type UpcomingPublicEvents = z.infer<typeof upcomingPublicEventsSchema>
