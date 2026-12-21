import type { BlockList } from '@partiful-clone/shared'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { fetchBlockList, unblockUser } from './safety-api'
import { settingsStyles } from './settings-styles'

/** Settings → Block List: the Users the signed-in User Blocks, each with Unblock. */
export function BlockListScreen() {
  const { authorizedFetch } = useSession()
  const [blockedUsers, setBlockedUsers] = useState<BlockList['blockedUsers']>()
  const [message, setMessage] = useState<string>()

  useEffect(() => {
    let isMounted = true
    fetchBlockList(API_URL, authorizedFetch).then((result) => {
      if (!isMounted) return
      if (result.isOk) setBlockedUsers(result.blockedUsers)
      else setMessage(result.message)
    })
    return () => { isMounted = false }
  }, [authorizedFetch])

  async function unblock(userId: string) {
    const result = await unblockUser(API_URL, userId, authorizedFetch)
    if (result.isOk) setBlockedUsers((current) => current?.filter(({ id }) => id !== userId))
    else Alert.alert('Couldn\'t unblock', result.message)
  }

  return (
    <ScrollView contentContainerStyle={settingsStyles.screen}>
      <Text style={settingsStyles.hint}>People you Block can't see your profile, comment on your Events or invite you.</Text>
      {blockedUsers === undefined && message === undefined && <ActivityIndicator />}
      {message !== undefined && <Text testID="block-list-error" style={settingsStyles.error}>{message}</Text>}
      {blockedUsers?.length === 0 && <Text testID="block-list-empty" style={settingsStyles.hint}>You haven't blocked anyone.</Text>}
      {blockedUsers?.map(({ id, displayName }) => (
        <View key={id} testID={`block-list-user-${id}`} style={settingsStyles.row}>
          <Text style={settingsStyles.rowText}>{displayName}</Text>
          <Pressable testID={`block-list-unblock-${id}`} accessibilityRole="button" onPress={() => unblock(id)}>
            <Text style={settingsStyles.action}>Unblock</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  )
}
