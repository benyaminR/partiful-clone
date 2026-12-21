import type { Event } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, Modal, Pressable, Share, Text, View } from 'react-native'
import { eventInviteShare } from './event-invite'
import { eventStyles } from './event-styles'
import { hostActionBarEntries, type HostActionBarEntry } from './host-action-bar-entries'

/** The floating bar of host controls on an Event page. Renders nothing for Guests and other viewers. */
export function HostActionBar({ event }: { event: Event }) {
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
      <MoreMenu eventId={event.id} isOpen={isMoreMenuOpen} onClose={() => setIsMoreMenuOpen(false)} />
    </>
  )
}

/** The More menu. It opens the Event Settings menu; later Units add Clone, Cancel, Delete and the rest. */
function MoreMenu({ eventId, isOpen, onClose }: { eventId: string, isOpen: boolean, onClose: () => void }) {
  function openEventSettings() {
    onClose()
    router.push(`/e/${eventId}/settings`)
  }

  return (
    <Modal visible={isOpen} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable testID="more-menu-backdrop" style={eventStyles.sheetBackdrop} onPress={onClose}>
        <View testID="more-menu" style={eventStyles.sheet}>
          <Pressable testID="more-menu-event-settings" accessibilityRole="button" style={eventStyles.menuRow} onPress={openEventSettings}>
            <Text style={eventStyles.menuRowText}>Event Settings</Text>
          </Pressable>
          <Pressable testID="more-menu-close" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={onClose}>
            <Text style={eventStyles.secondaryButtonText}>Close</Text>
          </Pressable>
        </View>
      </Pressable>
    </Modal>
  )
}
