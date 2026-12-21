import type { Event, EventPage } from '@partiful-clone/shared'
import { createEventInCalendarAsync } from 'expo-calendar/legacy'
import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, Modal, Pressable, Share, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { calendarFileUrl, deviceCalendarEvent, hasCalendarFile } from './add-to-calendar'
import { cancelEvent, cloneEvent, deleteEvent, setMute } from './event-api'
import { shareEvent } from './event-share-buttons'
import { eventStyles } from './event-styles'
import { hostActionBarEntries, pendingBadgeCount, type HostActionBarEntry } from './host-action-bar-entries'
import { moreMenuEntries, type MoreMenuEntry } from './more-menu-entries'

/**
 * The floating bar of host controls on an Event page. Renders nothing for Guests and other viewers.
 * Pending carries a badge counting the Pending Guests and opens the Approval Queue.
 * `onCancel` gets the Event once its Host or a Cohost has cancelled it from the More menu, `onChange` the Event page
 * once they muted or unmuted it there.
 */
export function HostActionBar({ event, onCancel, onChange }: { event: EventPage, onCancel: (event: Event) => void, onChange: (event: EventPage) => void }) {
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false)
  const entries = hostActionBarEntries(event)
  if (entries.length === 0) return null
  const pendingBadge = pendingBadgeCount(event)

  const actions: Partial<Record<HostActionBarEntry, () => void>> = {
    Edit: () => router.push(`/e/${event.id}/edit`),
    Blast: () => router.push(`/e/${event.id}/blast`),
    Pending: () => router.push(`/e/${event.id}/approval-queue`),
    Invite: () => shareEvent(event),
    More: () => setIsMoreMenuOpen(true),
  }

  return (
    <>
      <View testID="host-action-bar" style={eventStyles.actionBar}>
        {entries.map((entry) => (
          <Pressable
            key={entry} testID={`host-action-bar-${entry.toLowerCase()}`} accessibilityRole="button"
            accessibilityLabel={entry === 'Pending' && pendingBadge !== null ? `Pending, ${pendingBadge} waiting` : entry}
            style={eventStyles.actionBarEntry} onPress={actions[entry]}
          >
            <Text style={eventStyles.actionBarEntryText}>{entry}</Text>
            {entry === 'Pending' && pendingBadge !== null && (
              <View testID="host-action-bar-pending-badge" style={eventStyles.unreadBadge}>
                <Text style={eventStyles.unreadBadgeText}>{pendingBadge}</Text>
              </View>
            )}
          </Pressable>
        ))}
      </View>
      <MoreMenu event={event} isOpen={isMoreMenuOpen} onClose={() => setIsMoreMenuOpen(false)} onCancel={onCancel} onChange={onChange} />
    </>
  )
}

/**
 * The More menu: Event Settings, Clone Event, View questionnaire responses, Make Flyer, Add to calendar, Mute Event (or Unmute Event),
 * and Cancel Event and Delete Event, each confirmed first; each viewer gets the entries `moreMenuEntries` gives them.
 */
export function MoreMenu({ event, isOpen, onClose, onCancel, onChange }: {
  event: EventPage
  isOpen: boolean
  onClose: () => void
  onCancel: (event: Event) => void
  onChange: (event: EventPage) => void
}) {
  const { authorizedFetch } = useSession()

  function confirmClone() {
    onClose()
    Alert.alert('Clone this Event?', 'You get a new Draft with its details and settings, without its Guests, comments or photos.', [
      { text: 'Not now', style: 'cancel' },
      {
        text: 'Clone Event',
        onPress: async () => {
          const result = await cloneEvent(API_URL, event.id, authorizedFetch)
          if (result.isOk) router.push(`/e/${result.event.id}`)
          else Alert.alert('Couldn\'t clone the Event', result.message)
        },
      },
    ])
  }

  function chooseCalendar() {
    onClose()
    offerCalendarChoices(event)
  }

  async function changeMute(isMuted: boolean) {
    onClose()
    const result = await setMute(API_URL, event.id, isMuted, authorizedFetch)
    if (result.isOk) onChange(result.event)
    else Alert.alert(isMuted ? 'Couldn\'t mute the Event' : 'Couldn\'t unmute the Event', result.message)
  }

  function confirmCancel() {
    onClose()
    Alert.alert('Cancel this Event?', 'Every Guest gets a Notification. The Event page stays up with a Cancelled banner.', [
      { text: 'Keep Event', style: 'cancel' },
      {
        text: 'Cancel Event',
        style: 'destructive',
        onPress: async () => {
          const result = await cancelEvent(API_URL, event.id, authorizedFetch)
          if (result.isOk) onCancel(result.event)
          else Alert.alert('Couldn\'t cancel the Event', result.message)
        },
      },
    ])
  }

  function confirmDelete() {
    onClose()
    Alert.alert('Delete this Event?', 'The Event, its Guests and everything on it are removed for good.', [
      { text: 'Keep Event', style: 'cancel' },
      {
        text: 'Delete Event',
        style: 'destructive',
        onPress: async () => {
          const result = await deleteEvent(API_URL, event.id, authorizedFetch)
          if (result.isOk) router.replace('/')
          else Alert.alert('Couldn\'t delete the Event', result.message)
        },
      },
    ])
  }

  function openEventSettings() {
    onClose()
    router.push(`/e/${event.id}/settings`)
  }

  function openQuestionnaireResponses() {
    onClose()
    router.push(`/e/${event.id}/questionnaire-responses`)
  }

  function openFlyer() {
    onClose()
    router.push(`/e/${event.id}/flyer`)
  }

  const actions: Record<MoreMenuEntry, () => void> = {
    'Event Settings': openEventSettings,
    'Clone Event': confirmClone,
    'View questionnaire responses': openQuestionnaireResponses,
    'Make Flyer': openFlyer,
    'Add to calendar': chooseCalendar,
    'Mute Event': () => void changeMute(true),
    'Unmute Event': () => void changeMute(false),
    'Cancel Event': confirmCancel,
    'Delete Event': confirmDelete,
  }

  return (
    <Modal visible={isOpen} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable testID="more-menu-backdrop" style={eventStyles.sheetBackdrop} onPress={onClose}>
        <View testID="more-menu" style={eventStyles.sheet}>
          {moreMenuEntries(event).map((entry) => (
            <Pressable
              key={entry} testID={`more-menu-${entry.toLowerCase().replaceAll(' ', '-')}`} accessibilityRole="button"
              style={eventStyles.menuRow} onPress={actions[entry]}
            >
              <Text style={[eventStyles.menuRowText, (entry === 'Cancel Event' || entry === 'Delete Event') && eventStyles.destructiveText]}>{entry}</Text>
            </Pressable>
          ))}
          <Pressable testID="more-menu-close" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={onClose}>
            <Text style={eventStyles.secondaryButtonText}>Close</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  )
}

/** Offers to add the Event to the device calendar and, once it has a calendar file, to share its .ics link. */
function offerCalendarChoices(event: EventPage) {
  const message = hasCalendarFile(event)
    ? 'Add the Event to this device\'s calendar, or share its .ics link for Google Calendar, iCal or Outlook.'
    : 'Add the Event to this device\'s calendar. Its .ics link works once the Event is Published.'
  Alert.alert('Add to calendar', message, [
    { text: 'Not now', style: 'cancel' },
    {
      text: 'Device calendar',
      onPress: async () => {
        try {
          await createEventInCalendarAsync(deviceCalendarEvent(event))
        } catch {
          Alert.alert('Couldn\'t open the calendar', 'Try the .ics link instead.')
        }
      },
    },
    ...(hasCalendarFile(event)
      ? [{
          text: 'Share .ics link',
          onPress: () => {
            const url = calendarFileUrl(API_URL, event.id)
            void Share.share({ url, message: url, title: event.title })
          },
        }]
      : []),
  ])
}
