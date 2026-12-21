import type { CommunitySummary, MyCommunities } from '@partiful-clone/shared'

/** The Communities a Host or Cohost may link an Event to: the ones they own, then the ones they are an Admin of. */
export function linkableCommunities({ owned, joined }: MyCommunities): CommunitySummary[] {
  return [...owned, ...joined.filter(({ role }) => role === 'Admin')]
}
