import type { OptOutList } from '@partiful-clone/shared'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchOptOutList, removeOptOut } from './safety-api'
import { settingsStyles } from './settings-styles'

/** Settings → Opt-Out List: the Hosts whose invites the signed-in User gets no more, each with Remove. */
export function OptOutListScreen() {
  const { authorizedFetch } = useSession()
  const [hosts, setHosts] = useState<OptOutList['hosts']>()
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    let isMounted = true
    fetchOptOutList(API_URL, authorizedFetch).then((result) => {
      if (!isMounted) return
      if (result.isOk) setHosts(result.hosts)
      else setMessage(result.message)
    })
    return () => { isMounted = false }
  }, [authorizedFetch])

  async function remove(hostId: string) {
    const result = await removeOptOut(API_URL, hostId, authorizedFetch)
    if (result.isOk) setHosts((current) => current?.filter(({ id }) => id !== hostId))
    else Alert.alert('Couldn\'t remove the Opt-Out', result.message)
  }

  return (
    <ScrollView contentContainerStyle={settingsStyles.screen}>
      <Text style={settingsStyles.hint}>You get no invites from these Hosts.</Text>
      {hosts === undefined && message === undefined && <ActivityIndicator />}
      {message !== undefined && <Text testID="opt-out-list-error" style={settingsStyles.error}>{message}</Text>}
      {hosts?.length === 0 && <Text testID="opt-out-list-empty" style={settingsStyles.hint}>You haven't opted out of any Host.</Text>}
      {hosts?.map(({ id, displayName }) => (
        <View key={id} testID={`opt-out-list-host-${id}`} style={settingsStyles.row}>
          <Text style={settingsStyles.rowText}>{displayName}</Text>
          <Pressable testID={`opt-out-list-remove-${id}`} accessibilityRole="button" onPress={() => remove(id)}>
            <Text style={settingsStyles.action}>Remove</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  )
}
