import type { EventPage } from '@partiful-clone/shared'

/** An entry of the Host Action Bar, the floating bar of host controls on an Event page. */
export type HostActionBarEntry = 'Edit' | 'Blast' | 'Pending' | 'Invite' | 'More'

/** Every entry in bar order, and whether it is built yet. The Unit that builds an entry flips it on. */
const ENTRIES: readonly { entry: HostActionBarEntry, isBuilt: boolean }[] = [
  { entry: 'Edit', isBuilt: true },
  { entry: 'Blast', isBuilt: false },
  { entry: 'Pending', isBuilt: true },
  { entry: 'Invite', isBuilt: true },
  { entry: 'More', isBuilt: true },
]

type HostActionBarEvent = Pick<EventPage, 'viewerRole' | 'requiresGuestApproval' | 'guestListPreview'>

/**
 * The Host Action Bar entries the viewer gets: the built ones for a Host or Cohost, none for anyone else.
 * Pending, which opens the Approval Queue, shows while the Event requires Guest Approval or has Pending Guests.
 */
export function hostActionBarEntries(event: HostActionBarEvent): HostActionBarEntry[] {
  if (event.viewerRole === null) return []
  const hasApprovalQueue = event.requiresGuestApproval || event.guestListPreview.counts.Pending > 0
  return ENTRIES
    .filter(({ entry, isBuilt }) => isBuilt && (entry !== 'Pending' || hasApprovalQueue))
    .map(({ entry }) => entry)
}

/** The number the badge on Pending shows: how many Guests are Pending, or `null` for no badge when none are. */
export function pendingBadgeCount({ guestListPreview }: Pick<EventPage, 'guestListPreview'>): number | null {
  const pending = guestListPreview.counts.Pending
  return pending > 0 ? pending : null
}
