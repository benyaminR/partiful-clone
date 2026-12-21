import type { CommunityMember } from '@partiful-clone/shared'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { fetchCommunityMembers, removeCommunityMember, setCommunityRole, type CommunityApiResult } from './community-api'
import { communityMemberActions, type CommunityMemberAction } from './community-member-actions'

/** The Community Members with their roles. Owners and Admins change roles and remove members here; anyone but the Owner can leave. */
export function CommunityMembersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch, stage } = useSession()
  const [members, setMembers] = useState<CommunityMember[]>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchCommunityMembers(API_URL, id, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setMembers(result.members)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [id, authorizedFetch]))

  if (members === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="community-members-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  const viewerId = stage.status === 'signed-in' ? stage.session.user.id : undefined
  const viewer = members.find((member) => member.id === viewerId)

  async function apply(change: Promise<CommunityApiResult<{ members: CommunityMember[] }>>) {
    const result = await change
    if (result.isOk) {
      setMembers(result.members)
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  async function act(member: CommunityMember, action: CommunityMemberAction) {
    if (action === 'Make Admin') return apply(setCommunityRole(API_URL, id, member.id, 'Admin', authorizedFetch))
    if (action === 'Make Member') return apply(setCommunityRole(API_URL, id, member.id, 'Member', authorizedFetch))
    if (action === 'Remove') return apply(removeCommunityMember(API_URL, id, member.id, authorizedFetch))
    const left = await removeCommunityMember(API_URL, id, member.id, authorizedFetch)
    if (left.isOk) router.dismissTo('/(tabs)/profile')
    else setMessage(left.message)
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      {members.map((member) => (
        <View key={member.id} style={[eventStyles.cardRow, eventStyles.menuRow]}>
          <Text testID={`community-member-${member.id}`} style={[eventStyles.menuRowText, eventStyles.rowItem]}>{member.displayName}</Text>
          <View style={eventStyles.badge}>
            <Text testID={`community-member-role-${member.id}`} style={eventStyles.badgeText}>{member.role}</Text>
          </View>
          {communityMemberActions(viewer, member).map((action) => (
            <Pressable
              key={action} testID={`community-member-${action.toLowerCase().replace(' ', '-')}-${member.id}`} accessibilityRole="button"
              onPress={() => act(member, action)}
            >
              <Text style={action === 'Remove' || action === 'Leave' ? eventStyles.destructiveText : eventStyles.detail}>{action}</Text>
            </Pressable>
          ))}
        </View>
      ))}
      {message !== undefined && <Text testID="community-members-message" style={eventStyles.error}>{message}</Text>}
    </ScrollView>
  )
}
