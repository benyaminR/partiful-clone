import type { Event } from '@partiful-clone/shared'
import { useState } from 'react'
import { Alert, Pressable, Text } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { optOutOfHost } from './safety-api'

/** On the Event page of an Event the viewer is Invited to: Opt-Out of the Event's Host's invites, then a note saying no more will come. */
export function OptOutOfHost({ host }: { host: Event['host'] }) {
  const { authorizedFetch } = useSession()
  const [hasOptedOut, setHasOptedOut] = useState(false)

  async function optOut() {
    const result = await optOutOfHost(API_URL, host.id, authorizedFetch)
    if (result.isOk) setHasOptedOut(true)
    else Alert.alert('Couldn\'t Opt-Out', result.message)
  }

  function confirmOptOut() {
    Alert.alert(
      `Opt-Out of ${host.displayName}'s invites?`,
      'You won\'t get invites to their Events. Undo it from Settings → Opt-Out List.',
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Opt-Out', style: 'destructive', onPress: optOut }],
    )
  }

  if (hasOptedOut) return <Text testID="opt-out-of-host-done" style={eventStyles.hint}>You won't get invites from {host.displayName} anymore.</Text>
  return (
    <Pressable testID="opt-out-of-host" accessibilityRole="button" onPress={confirmOptOut}>
      <Text style={eventStyles.hint}>Opt-Out of invites from {host.displayName}</Text>
    </Pressable>
  )
}
