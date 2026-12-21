import type { EventPage } from '@partiful-clone/shared'

/** What the guest list says about who may see it, or `null` when every Guest sees every Guest. */
export function guestListNotice({ viewerRole, guestListDisplay }: Pick<EventPage, 'viewerRole' | 'guestListDisplay'>): string | null {
  if (guestListDisplay === 'All Guests') return null
  if (viewerRole === null) return guestListDisplay === 'Going only' ? 'Only Going Guests are shown' : 'Only the Hosts can see the guest list'
  return guestListDisplay === 'Going only' ? 'Guests see only the Going Guests' : 'Only you and your Cohosts see the guest list'
}

/** What the Event page says under a location hidden until Going, or `null` when the viewer sees the whole address and so does everyone. */
export function hiddenAddressHint(
  { viewerRole, viewerGuestStatus, isAddressHiddenUntilGoing }: Pick<EventPage, 'viewerRole' | 'viewerGuestStatus' | 'isAddressHiddenUntilGoing'>,
): string | null {
  if (!isAddressHiddenUntilGoing) return null
  if (viewerRole !== null) return 'Guests see only the city until they\'re Going'
  return viewerGuestStatus === 'Going' ? null : 'The exact address shows once you\'re Going'
}
