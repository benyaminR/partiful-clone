import type { EventPage } from '@partiful-clone/shared'

/** The Plus One stepper's count after a step of `step`, kept between none and the Event's Plus One limit. */
export const stepPlusOnes = (plusOnes: number, step: number, plusOneLimit: number): number =>
  Math.min(plusOneLimit, Math.max(0, plusOnes + step))

/** What the RSVP bar says about the Event's Capacity, or `null` when it is Unlimited. */
export function formatSpotsLeft({ spotsLeft, waitlistEnabled }: Pick<EventPage, 'spotsLeft' | 'waitlistEnabled'>): string | null {
  if (spotsLeft === null) return null
  if (spotsLeft > 0) return `${spotsLeft} ${spotsLeft === 1 ? 'spot' : 'spots'} left`
  return waitlistEnabled ? 'Event is full: RSVP Going to join the Waitlist' : 'Event is full'
}
