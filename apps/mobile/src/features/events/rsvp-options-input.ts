import { rsvpOptionsRequestSchema, type RsvpButtonStyle, type RsvpOptions, type RsvpOptionsRequest } from '@partiful-clone/shared'
import type { InputReading } from '@/features/auth/auth-input'
import { readDate, readTime, toWallClock } from './event-editor-input'
import { zonedTimeToUtc } from './zoned-time'

/** What the RSVP Options screen's fields hold. The RSVP Deadline's date is `YYYY-MM-DD` and its time `HH:MM`, in `timezone`. */
export interface RsvpOptionsInput {
  isMaybeEnabled: boolean
  rsvpButtonStyle: RsvpButtonStyle
  /** The "Accept RSVPs until" toggle. Off means no RSVP Deadline. */
  hasRsvpDeadline: boolean
  rsvpDeadlineDate: string
  rsvpDeadlineTime: string
  /** The Event's timezone, the one the RSVP Deadline is entered in. */
  timezone: string
  /** The "Allow Guests to invite Mutuals" toggle. */
  allowsGuestsToInviteMutuals: boolean
}

/** The fields checked against the API's contract: the request to send, or the first problem to show. */
export function readRsvpOptionsInput(input: RsvpOptionsInput): InputReading<RsvpOptionsRequest> {
  let rsvpDeadline: string | null = null
  if (input.hasRsvpDeadline) {
    const date = readDate(input.rsvpDeadlineDate)
    if (date === undefined) return { isValid: false, message: 'Enter the RSVP Deadline date as YYYY-MM-DD' }
    const time = readTime(input.rsvpDeadlineTime)
    if (time === undefined) return { isValid: false, message: 'Enter the RSVP Deadline time as HH:MM (24-hour)' }
    rsvpDeadline = zonedTimeToUtc({ ...date, ...time }, input.timezone).toISOString()
  }

  const parsed = rsvpOptionsRequestSchema.safeParse({
    isMaybeEnabled: input.isMaybeEnabled,
    rsvpButtonStyle: input.rsvpButtonStyle,
    rsvpDeadline,
    allowsGuestsToInviteMutuals: input.allowsGuestsToInviteMutuals,
  })
  if (!parsed.success) return { isValid: false, message: parsed.error.issues[0]?.message ?? 'Check your RSVP Options' }
  return { isValid: true, request: parsed.data }
}

/** The fields filled with the Event's RSVP Options, so a Host can change them. */
export function toRsvpOptionsInput({ isMaybeEnabled, rsvpButtonStyle, rsvpDeadline, allowsGuestsToInviteMutuals }: RsvpOptions, timezone: string): RsvpOptionsInput {
  const deadline = rsvpDeadline === null ? undefined : toWallClock(rsvpDeadline, timezone)
  return {
    isMaybeEnabled,
    rsvpButtonStyle,
    hasRsvpDeadline: deadline !== undefined,
    rsvpDeadlineDate: deadline?.date ?? '',
    rsvpDeadlineTime: deadline?.time ?? '',
    timezone,
    allowsGuestsToInviteMutuals,
  }
}
