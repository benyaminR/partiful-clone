import type { Mutual } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { fetchMutuals } from './user-profile-api'

/** The Mutuals section of the Profile tab: the Users who were Going to the same Events as the User, each opening their profile. */
export function MutualsSection() {
  const { authorizedFetch } = useSession()
  const [mutuals, setMutuals] = useState<Mutual[]>()
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    let isMounted = true
    fetchMutuals(API_URL, authorizedFetch).then((result) => {
      if (!isMounted) return
      if (result.isOk) setMutuals(result.mutuals)
      else setMessage(result.message)
    })
    return () => { isMounted = false }
  }, [authorizedFetch])

  return (
    <View testID="profile-mutuals" style={[eventStyles.card, { alignSelf: 'stretch' }]}>
      <Text style={eventStyles.cardTitle}>Mutuals</Text>
      {mutuals?.length === 0 && <Text style={eventStyles.hint}>Go to Events and the other Going Guests become your Mutuals.</Text>}
      {mutuals?.map((mutual) => (
        <Pressable key={mutual.id} testID={`profile-mutual-${mutual.id}`} accessibilityRole="button" onPress={() => router.push(`/u/${mutual.id}`)}>
          <Text style={eventStyles.detail}>{mutual.displayName}</Text>
        </Pressable>
      ))}
      {message !== undefined && <Text testID="profile-mutuals-error" style={eventStyles.error}>{message}</Text>}
    </View>
  )
}
