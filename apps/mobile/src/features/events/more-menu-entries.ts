import type { Event } from '@partiful-clone/shared'

/** An entry of the Host Action Bar's More menu. Later Units add Clone, Add to calendar and the rest. */
export type MoreMenuEntry = 'Event Settings' | 'View questionnaire responses' | 'Cancel Event' | 'Delete Event'

/**
 * The More menu entries the viewer gets: Event Settings and View questionnaire responses for a Host or Cohost,
 * Cancel Event while the Event is Published, and Delete Event for the Host only (SPEC 2.3).
 */
export function moreMenuEntries({ viewerRole, status }: Pick<Event, 'viewerRole' | 'status'>): MoreMenuEntry[] {
  if (viewerRole === null) return []
  const entries: MoreMenuEntry[] = ['Event Settings', 'View questionnaire responses']
  if (status === 'Published') entries.push('Cancel Event')
  if (viewerRole === 'Host') entries.push('Delete Event')
  return entries
}
