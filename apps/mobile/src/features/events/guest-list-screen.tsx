import type { GuestList } from '@partiful-clone/shared'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { guestListNotice } from './display-and-privacy'
import { fetchGuestList } from './event-api'
import { eventStyles } from './event-styles'
import { initialsOf } from './guest-list-preview'
import { useEvent } from './use-event'

/** The Event's full guest list: the Guests the viewer may see per its Guest List Display, with their Guest Status. */
export function GuestListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const { event } = useEvent(id)
  const [guests, setGuests] = useState<GuestList['guests']>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchGuestList(API_URL, id, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setGuests(result.guests)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [id, authorizedFetch]))

  if (guests === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="guest-list-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  const notice = event === undefined ? null : guestListNotice(event)
  return (
    <ScrollView testID="guest-list" contentContainerStyle={eventStyles.scroll}>
      {notice !== null && <Text testID="guest-list-notice" style={eventStyles.hint}>{notice}</Text>}
      {guests.length === 0 && notice === null && <Text style={eventStyles.hint}>No Guests yet</Text>}
      {guests.map((guest) => (
        <View key={guest.id} testID={`guest-list-guest-${guest.id}`} style={eventStyles.cardRow}>
          <View accessibilityLabel={guest.displayName} style={eventStyles.avatar}>
            <Text style={eventStyles.avatarText}>{initialsOf(guest.displayName)}</Text>
          </View>
          <Text style={[eventStyles.detail, eventStyles.rowItem]}>
            {guest.displayName}{guest.plusOnes > 0 ? ` +${guest.plusOnes}` : ''}
          </Text>
          <Text style={eventStyles.hint}>{guest.guestStatus}</Text>
        </View>
      ))}
    </ScrollView>
  )
}
