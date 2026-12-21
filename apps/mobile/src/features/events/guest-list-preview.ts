import type { GuestStatus } from '@partiful-clone/shared'

/** The Guest Statuses the guest list preview counts, in order. Pending and Declined are for Hosts only. */
const PREVIEWED_GUEST_STATUSES = ['Going', 'Maybe', 'Can\'t Go', 'Invited', 'Waitlisted'] as const satisfies readonly GuestStatus[]

/** E.g. "12 Going · 1 Maybe · 3 Can't Go": the previewed Guest Statuses that have Guests. */
export function formatGuestCounts(counts: Record<GuestStatus, number>): string {
  const parts = PREVIEWED_GUEST_STATUSES.filter((status) => counts[status] > 0).map((status) => `${counts[status]} ${status}`)
  return parts.length === 0 ? 'No RSVPs yet' : parts.join(' · ')
}

/** The initials an avatar shows: the first letters of the first two words of a name. */
export function initialsOf(displayName: string): string {
  const initials = displayName.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]!.toUpperCase()).join('')
  return initials === '' ? '?' : initials
}
