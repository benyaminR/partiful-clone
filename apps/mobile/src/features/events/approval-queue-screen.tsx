import type { PendingGuest } from '@partiful-clone/shared'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { approveGuest, declineGuest, fetchApprovalQueue } from './event-api'
import { eventStyles } from './event-styles'
import { initialsOf } from './guest-list-preview'

/**
 * The Approval Queue, opened from Pending on the Host Action Bar: the Event's Pending Guests, longest Pending first.
 * Approving gives a Guest the Guest Status their RSVP chose; declining makes them Declined. Either way they get a Notification.
 */
export function ApprovalQueueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const [guests, setGuests] = useState<PendingGuest[]>()
  const [message, setMessage] = useState<string>()
  const [decidingGuestId, setDecidingGuestId] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchApprovalQueue(API_URL, id, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setGuests(result.guests)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [id, authorizedFetch]))

  async function decide(guestId: string, decision: typeof approveGuest) {
    setDecidingGuestId(guestId)
    const result = await decision(API_URL, id, guestId, authorizedFetch)
    setDecidingGuestId(undefined)
    if (result.isOk) {
      setGuests(result.guests)
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  if (guests === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="approval-queue-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  return (
    <ScrollView testID="approval-queue" contentContainerStyle={eventStyles.scroll}>
      {message !== undefined && <Text testID="approval-queue-message" style={eventStyles.error}>{message}</Text>}
      {guests.length === 0 && <Text testID="approval-queue-empty" style={eventStyles.hint}>No one is waiting for approval.</Text>}
      {guests.map((guest) => {
        const isDeciding = decidingGuestId === guest.id
        return (
          <View key={guest.id} testID={`approval-queue-guest-${guest.id}`} style={eventStyles.card}>
            <View style={eventStyles.cardRow}>
              <View accessibilityLabel={guest.displayName} style={eventStyles.avatar}>
                <Text style={eventStyles.avatarText}>{initialsOf(guest.displayName)}</Text>
              </View>
              <View style={eventStyles.cardDetails}>
                <Text style={eventStyles.cardTitle}>{guest.displayName}</Text>
                <Text style={eventStyles.hint}>RSVP'd {guest.rsvpGuestStatus}</Text>
              </View>
            </View>
            <View style={eventStyles.row}>
              <Pressable
                testID={`approval-queue-decline-${guest.id}`} accessibilityRole="button" disabled={isDeciding}
                style={[eventStyles.secondaryButton, eventStyles.rowItem, isDeciding && eventStyles.disabled]}
                onPress={() => decide(guest.id, declineGuest)}
              >
                <Text style={eventStyles.secondaryButtonText}>Decline</Text>
              </Pressable>
              <Pressable
                testID={`approval-queue-approve-${guest.id}`} accessibilityRole="button" disabled={isDeciding}
                style={[eventStyles.primaryButton, eventStyles.rowItem, isDeciding && eventStyles.disabled]}
                onPress={() => decide(guest.id, approveGuest)}
              >
                <Text style={eventStyles.primaryButtonText}>Approve</Text>
              </Pressable>
            </View>
          </View>
        )
      })}
    </ScrollView>
  )
}
