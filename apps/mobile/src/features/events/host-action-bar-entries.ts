import type { Event } from '@partiful-clone/shared'

/** An entry of the Host Action Bar, the floating bar of host controls on an Event page. */
export type HostActionBarEntry = 'Edit' | 'Blast' | 'Pending' | 'Invite' | 'More'

/** Every entry in bar order, and whether it is built yet. The Unit that builds an entry flips it on. */
const ENTRIES: readonly { entry: HostActionBarEntry, isBuilt: boolean }[] = [
  { entry: 'Edit', isBuilt: true },
  { entry: 'Blast', isBuilt: false },
  { entry: 'Pending', isBuilt: false },
  { entry: 'Invite', isBuilt: true },
  { entry: 'More', isBuilt: true },
]

/** The Host Action Bar entries the viewer gets: the built ones for a Host or Cohost, none for anyone else. */
export function hostActionBarEntries({ viewerRole }: Pick<Event, 'viewerRole'>): HostActionBarEntry[] {
  if (viewerRole === null) return []
  return ENTRIES.filter(({ isBuilt }) => isBuilt).map(({ entry }) => entry)
}
