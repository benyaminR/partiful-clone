import type { CommunityPage } from '@partiful-clone/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { RoomsList } from '@/features/rooms/rooms-list'
import { joinCommunity } from './community-api'
import { CommunityAvatar } from './community-avatar'
import { CommunityPhotosTab, LinkedEventsTab, UpcomingLinkedEvents } from './community-tabs'
import { formatMemberCount } from './member-count'
import { useCommunity } from './use-community'

const COMMUNITY_TABS = ['Home', 'Events', 'Photos'] as const

type CommunityTab = typeof COMMUNITY_TABS[number]

/**
 * A Community: its header (avatar, name, member count, location badge, Add members for Owners and Admins) and its
 * Home, Events and Photos tabs. Opened from a Community Invite Link, it carries the invite token so the User can join.
 */
export function CommunityScreen() {
  const { id, invite } = useLocalSearchParams<{ id: string, invite?: string }>()
  const { authorizedFetch } = useSession()
  const { community, setCommunity, message, setMessage } = useCommunity(id, invite)
  const [tab, setTab] = useState<CommunityTab>('Home')
  const [isJoining, setIsJoining] = useState(false)

  if (community === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="community-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  async function join() {
    setIsJoining(true)
    const result = await joinCommunity(API_URL, id, invite, authorizedFetch)
    setIsJoining(false)
    if (result.isOk) {
      setCommunity(result.community)
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  const managesCommunityMembers = community.viewerRole === 'Owner' || community.viewerRole === 'Admin'
  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <CommunityAvatar avatarUrl={community.avatarUrl} name={community.name} size={96} />
        <Text testID="community-name" style={eventStyles.title}>{community.name}</Text>
        <Pressable testID="community-member-count" accessibilityRole="button" onPress={() => router.push(`/c/${id}/members`)}>
          <Text style={eventStyles.detail}>{formatMemberCount(community.memberCount)}</Text>
        </Pressable>
        {community.location !== null && (
          <View testID="community-location" style={eventStyles.badge}>
            <Text style={eventStyles.badgeText}>📍 {community.location}</Text>
          </View>
        )}
      </View>

      {community.viewerRole === null && (
        <Pressable
          testID="community-join" accessibilityRole="button" disabled={isJoining}
          style={[eventStyles.primaryButton, isJoining && eventStyles.disabled]} onPress={join}
        >
          <Text style={eventStyles.primaryButtonText}>Join</Text>
        </Pressable>
      )}
      {managesCommunityMembers && (
        <Pressable
          testID="community-add-members" accessibilityRole="button" style={eventStyles.secondaryButton}
          onPress={() => router.push(`/c/${id}/add-members`)}
        >
          <Text style={eventStyles.secondaryButtonText}>Add members</Text>
        </Pressable>
      )}
      {message !== undefined && <Text testID="community-message" style={eventStyles.error}>{message}</Text>}

      <View style={eventStyles.tabs}>
        {COMMUNITY_TABS.map((each) => (
          <Pressable
            key={each} testID={`community-tab-${each}`} accessibilityRole="tab" accessibilityState={{ selected: tab === each }}
            style={[eventStyles.tab, tab === each && eventStyles.tabSelected]} onPress={() => setTab(each)}
          >
            <Text style={[eventStyles.tabText, tab === each && eventStyles.tabTextSelected]}>{each}</Text>
          </Pressable>
        ))}
      </View>

      <CommunityTabContent tab={tab} community={community} managesRooms={managesCommunityMembers} />
    </ScrollView>
  )
}

/**
 * The selected tab of the Community: its welcome description, upcoming Linked Events and Rooms on Home, then its Events
 * and Photos tabs.
 */
function CommunityTabContent({ tab, community, managesRooms }: {
  tab: CommunityTab, community: CommunityPage, managesRooms: boolean,
}) {
  return (
    <>
      {tab === 'Home' && (
        <>
          <Text testID="community-welcome-description" style={eventStyles.description}>
            {community.welcomeDescription ?? `Welcome to ${community.name}!`}
          </Text>
          <UpcomingLinkedEvents communityId={community.id} />
          <RoomsList communityId={community.id} managesRooms={managesRooms} />
        </>
      )}
      {tab === 'Events' && <LinkedEventsTab communityId={community.id} />}
      {tab === 'Photos' && <CommunityPhotosTab communityId={community.id} />}
    </>
  )
}
