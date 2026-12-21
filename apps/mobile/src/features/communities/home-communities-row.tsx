import type { CommunitySummary } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { eventStyles } from '@/features/events/event-styles'
import { CommunityAvatar } from './community-avatar'
import { useMyCommunities } from './use-my-communities'

/** Home's My Communities row of cards, the ones the User owns first and then the ones they joined. Hidden while they have none. */
export function HomeCommunitiesRow() {
  const communities = useMyCommunities()
  const mine: CommunitySummary[] = [...communities?.owned ?? [], ...communities?.joined ?? []]
  if (mine.length === 0) return undefined
  return (
    <View testID="home-communities" style={{ gap: 8 }}>
      <Text style={eventStyles.cardTitle}>My Communities</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {mine.map((community) => (
          <Pressable
            key={community.id} testID={`home-community-${community.id}`} accessibilityRole="button"
            style={[eventStyles.card, { width: 140, alignItems: 'center', gap: 8 }]} onPress={() => router.push(`/c/${community.id}`)}
          >
            <CommunityAvatar avatarUrl={community.avatarUrl} name={community.name} size={56} />
            <Text style={eventStyles.cardTitle} numberOfLines={1}>{community.name}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  )
}
