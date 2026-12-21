import { RSVP_GUEST_STATUSES, formatEventTime, type RsvpButtonStyle, type RsvpOptions, type RsvpRequest } from '@partiful-clone/shared'

type RsvpGuestStatus = RsvpRequest['guestStatus']

/**
 * The Guest Statuses the RSVP bar offers: Going, Maybe and Can't Go, or only Going and Can't Go while Maybe is disabled.
 * A ticketed Event offers no Going: buying a Ticket makes the Guest Going.
 */
export const offeredRsvpGuestStatuses = ({ isMaybeEnabled }: Pick<RsvpOptions, 'isMaybeEnabled'>, { isTicketed = false } = {}): RsvpGuestStatus[] =>
  RSVP_GUEST_STATUSES.filter((guestStatus) => (isMaybeEnabled || guestStatus !== 'Maybe') && !(isTicketed && guestStatus === 'Going'))

/** How an RSVP Button Style draws the buttons: the mark before each Guest Status, and the colour of the chosen one. */
const BUTTON_STYLES: Record<RsvpButtonStyle, { marks: Record<RsvpGuestStatus, string>, chosenColor: string }> = {
  Classic: { marks: { Going: '', Maybe: '', 'Can\'t Go': '' }, chosenColor: '#111' },
  Hearts: { marks: { Going: '💖', Maybe: '💛', 'Can\'t Go': '💔' }, chosenColor: '#e0457b' },
  Emojis: { marks: { Going: '🎉', Maybe: '🤔', 'Can\'t Go': '😢' }, chosenColor: '#6c4ee3' },
}

/** An RSVP button's label and the background it takes once chosen, in the Event's RSVP Button Style. */
export function rsvpButtonLook(rsvpButtonStyle: RsvpButtonStyle, guestStatus: RsvpGuestStatus): { label: string, chosenColor: string } {
  const { marks, chosenColor } = BUTTON_STYLES[rsvpButtonStyle]
  const mark = marks[guestStatus]
  return { label: mark === '' ? guestStatus : `${mark} ${guestStatus}`, chosenColor }
}

/** E.g. "RSVP by Fri, Jan 15, 2027 · 12:00 PM EST", in the Event's timezone. */
export const formatRsvpDeadline = (rsvpDeadline: string, timezone: string): string =>
  `RSVP by ${formatEventTime({ startsAt: rsvpDeadline, endsAt: null, timezone })}`
