import type { AddableMutuals } from '@partiful-clone/shared'
import * as Clipboard from 'expo-clipboard'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { addCommunityMember, fetchAddableMutuals } from './community-api'
import { useCommunity } from './use-community'

/** Add members, for Owners and Admins: share the Community Invite Link, or add Mutuals straight away. */
export function AddMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const { community } = useCommunity(id)
  const [mutuals, setMutuals] = useState<AddableMutuals['mutuals']>()
  const [message, setMessage] = useState<string>()
  const [isCopied, setIsCopied] = useState(false)

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchAddableMutuals(API_URL, id, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setMutuals(result.mutuals)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [id, authorizedFetch]))

  async function add(userId: string) {
    const result = await addCommunityMember(API_URL, id, userId, authorizedFetch)
    if (result.isOk) {
      setMutuals((current) => current?.filter((mutual) => mutual.id !== userId))
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  async function copyInviteLink(inviteLink: string) {
    await Clipboard.setStringAsync(inviteLink)
    setIsCopied(true)
  }

  async function shareInviteLink(name: string, inviteLink: string) {
    try {
      await Share.share({ message: `Join ${name}: ${inviteLink}` })
    } catch {
      Alert.alert('Couldn\'t open the share sheet', 'Try again.')
    }
  }

  const inviteLink = community?.inviteLink ?? null
  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      <Text style={eventStyles.label}>Community Invite Link</Text>
      {inviteLink !== null && community !== undefined && (
        <View style={eventStyles.linkBox}>
          <Text style={eventStyles.hint}>Anyone who opens this link can join.</Text>
          <Text testID="add-members-invite-link" selectable style={eventStyles.detail}>{inviteLink}</Text>
          <View style={eventStyles.row}>
            <Pressable
              testID="add-members-copy-invite-link" accessibilityRole="button" style={[eventStyles.secondaryButton, eventStyles.shareButton]}
              onPress={() => copyInviteLink(inviteLink)}
            >
              <Text style={eventStyles.secondaryButtonText}>{isCopied ? 'Link copied' : 'Copy link'}</Text>
            </Pressable>
            <Pressable
              testID="add-members-share-invite-link" accessibilityRole="button" style={[eventStyles.primaryButton, eventStyles.shareButton]}
              onPress={() => shareInviteLink(community.name, inviteLink)}
            >
              <Text style={eventStyles.primaryButtonText}>Share</Text>
            </Pressable>
          </View>
        </View>
      )}

      <Text style={eventStyles.label}>Mutuals</Text>
      {mutuals === undefined && message === undefined && <ActivityIndicator />}
      {mutuals?.length === 0 && <Text style={eventStyles.hint}>Users you were Going with at an Event show up here.</Text>}
      {mutuals?.map((mutual) => (
        <View key={mutual.id} style={[eventStyles.cardRow, eventStyles.menuRow]}>
          <Text style={[eventStyles.menuRowText, eventStyles.rowItem]}>{mutual.displayName}</Text>
          <Pressable testID={`add-members-add-${mutual.id}`} accessibilityRole="button" onPress={() => add(mutual.id)}>
            <Text style={eventStyles.detail}>Add</Text>
          </Pressable>
        </View>
      ))}
      {message !== undefined && <Text testID="add-members-message" style={eventStyles.error}>{message}</Text>}
    </ScrollView>
  )
}
