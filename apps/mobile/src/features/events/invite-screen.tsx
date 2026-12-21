import type { Mutual } from '@partiful-clone/shared'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchInvitePicker, inviteMutuals } from './event-api'
import { shareEvent } from './event-share-buttons'
import { eventStyles } from './event-styles'
import { useEvent } from './use-event'

/**
 * The Invite Picker: the viewer's Mutuals who are not yet the Event's Host, a Cohost or a Guest, each invited with one
 * tap (they become Invited and get a Notification), and the share sheet for everyone else.
 */
export function InviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const { event } = useEvent(id)
  const [mutuals, setMutuals] = useState<Mutual[]>()
  const [invitedNames, setInvitedNames] = useState<string[]>([])
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchInvitePicker(API_URL, id, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setMutuals(result.mutuals)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [id, authorizedFetch]))

  async function invite(mutual: Mutual) {
    const result = await inviteMutuals(API_URL, id, [mutual.id], authorizedFetch)
    if (result.isOk) {
      setMutuals(result.mutuals)
      setInvitedNames((names) => [...names, mutual.displayName])
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  if (mutuals === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="invite-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      {event !== undefined && (
        <Pressable testID="invite-share" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={() => shareEvent(event)}>
          <Text style={eventStyles.secondaryButtonText}>Share</Text>
        </Pressable>
      )}

      <Text style={eventStyles.label}>Mutuals</Text>
      {mutuals.length === 0 && <Text testID="invite-no-mutuals" style={eventStyles.hint}>No Mutuals left to invite. Mutuals are Users who were Going to the same Events as you.</Text>}
      {mutuals.map((mutual) => (
        <View key={mutual.id} style={[eventStyles.cardRow, eventStyles.menuRow]}>
          <Text testID={`invite-mutual-${mutual.id}`} style={[eventStyles.menuRowText, eventStyles.rowItem]}>{mutual.displayName}</Text>
          <Pressable testID={`invite-add-${mutual.id}`} accessibilityRole="button" onPress={() => invite(mutual)}>
            <Text style={eventStyles.detail}>Invite</Text>
          </Pressable>
        </View>
      ))}

      {invitedNames.length > 0 && <Text testID="invite-invited" style={eventStyles.hint}>Invited: {invitedNames.join(', ')}</Text>}
      {message !== undefined && <Text testID="invite-message" style={eventStyles.error}>{message}</Text>}
    </ScrollView>
  )
}
