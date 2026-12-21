import type { GuestStatus } from '@partiful-clone/shared'

/** What the Event page tells a Guest whose RSVP awaits or met a Host's decision; `undefined` for every other viewer. */
export function rsvpStatusNote(viewerGuestStatus: GuestStatus | null): string | undefined {
  if (viewerGuestStatus === 'Pending') return 'Waiting for the Host\'s approval'
  if (viewerGuestStatus === 'Declined') return 'The Host declined your RSVP'
  return undefined
}
