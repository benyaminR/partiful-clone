import type { Event } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, Modal, Pressable, Share, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { cancelEvent, deleteEvent } from './event-api'
import { eventInviteShare } from './event-invite'
import { eventStyles } from './event-styles'
import { hostActionBarEntries, type HostActionBarEntry } from './host-action-bar-entries'
import { moreMenuEntries, type MoreMenuEntry } from './more-menu-entries'

/**
 * The floating bar of host controls on an Event page. Renders nothing for Guests and other viewers.
 * `onCancel` gets the Event once its Host or a Cohost has cancelled it from the More menu.
 */
export function HostActionBar({ event, onCancel }: { event: Event, onCancel: (event: Event) => void }) {
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false)
  const entries = hostActionBarEntries(event)
  if (entries.length === 0) return null

  async function invite() {
    try {
      await Share.share(eventInviteShare(event))
    } catch {
      Alert.alert('Couldn\'t open the share sheet', 'Try again.')
    }
  }

  const actions: Partial<Record<HostActionBarEntry, () => void>> = {
    Edit: () => router.push(`/e/${event.id}/edit`),
    Invite: invite,
    More: () => setIsMoreMenuOpen(true),
  }

  return (
    <>
      <View testID="host-action-bar" style={eventStyles.actionBar}>
        {entries.map((entry) => (
          <Pressable
            key={entry} testID={`host-action-bar-${entry.toLowerCase()}`} accessibilityRole="button"
            style={eventStyles.actionBarEntry} onPress={actions[entry]}
          >
            <Text style={eventStyles.actionBarEntryText}>{entry}</Text>
          </Pressable>
        ))}
      </View>
      <MoreMenu event={event} isOpen={isMoreMenuOpen} onClose={() => setIsMoreMenuOpen(false)} onCancel={onCancel} />
    </>
  )
}

/** The More menu: Event Settings, and Cancel Event and Delete Event, each confirmed first. */
function MoreMenu({ event, isOpen, onClose, onCancel }: {
  event: Event
  isOpen: boolean
  onClose: () => void
  onCancel: (event: Event) => void
}) {
  const { authorizedFetch } = useSession()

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

  const actions: Record<MoreMenuEntry, () => void> = {
    'Event Settings': openEventSettings,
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
              <Text style={[eventStyles.menuRowText, entry !== 'Event Settings' && eventStyles.destructiveText]}>{entry}</Text>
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
