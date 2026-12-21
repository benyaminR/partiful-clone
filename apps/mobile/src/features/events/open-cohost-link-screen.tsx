import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { openCohostLink } from './event-api'
import { eventStyles } from './event-styles'

/** Where a Cohost Link (`partiful-clone://cohost/{token}`) lands: it makes the User a Cohost, then opens the Event. */
export function OpenCohostLinkScreen() {
  const { token } = useLocalSearchParams<{ token: string }>()
  const { authorizedFetch } = useSession()
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    let isMounted = true
    openCohostLink(API_URL, token, authorizedFetch).then((result) => {
      if (!isMounted) return
      if (result.isOk) router.replace(`/e/${result.event.id}`)
      else setMessage(result.message)
    })
    return () => { isMounted = false }
  }, [token, authorizedFetch])

  return (
    <View style={eventStyles.centered}>
      {message === undefined ? <ActivityIndicator /> : <Text testID="open-cohost-link-error" style={eventStyles.error}>{message}</Text>}
    </View>
  )
}
