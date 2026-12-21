import type { EventPage } from '@partiful-clone/shared'

/** An entry of the More menu on an Event page. */
export type MoreMenuEntry =
  | 'Event Settings'
  | 'Clone Event'
  | 'View questionnaire responses'
  | 'Make Flyer'
  | 'Add to calendar'
  | 'Mute Event'
  | 'Unmute Event'
  | 'Cancel Event'
  | 'Delete Event'

/**
 * The More menu entries the viewer gets. Anyone can Add to calendar, except while the Event shows "Date TBD"; the Host, Cohosts and Guests, whom the Event
 * notifies, can Mute it (or Unmute it once muted). A Host or Cohost also gets Event Settings, Clone Event and View
 * questionnaire responses, Make Flyer and Cancel Event while the Event is Published, and the Host alone Delete Event (SPEC 2.3).
 */
export function moreMenuEntries({ viewerRole, status, viewerGuestStatus, viewerHasMuted, isDateTbd }: Pick<EventPage, 'viewerRole' | 'status' | 'viewerGuestStatus' | 'viewerHasMuted' | 'isDateTbd'>): MoreMenuEntry[] {
  const muteEntry: MoreMenuEntry = viewerHasMuted ? 'Unmute Event' : 'Mute Event'
  const calendarEntries: MoreMenuEntry[] = isDateTbd ? [] : ['Add to calendar']
  if (viewerRole === null) return viewerGuestStatus === null ? calendarEntries : [...calendarEntries, muteEntry]
  const isPublished = status === 'Published'
  const entries: MoreMenuEntry[] = [
    'Event Settings', 'Clone Event', 'View questionnaire responses', ...(isPublished ? ['Make Flyer' as const] : []), ...calendarEntries, muteEntry,
  ]
  if (isPublished) entries.push('Cancel Event')
  if (viewerRole === 'Host') entries.push('Delete Event')
  return entries
}
