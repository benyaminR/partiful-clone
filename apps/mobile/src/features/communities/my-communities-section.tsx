import type { CommunitySummary } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { CommunityAvatar } from './community-avatar'
import { formatMemberCount } from './member-count'
import { useMyCommunities } from './use-my-communities'

/** The Profile's Communities section: the ones the User owns and the ones they joined, under their own headings, and Create a Community. */
export function MyCommunitiesSection() {
  const communities = useMyCommunities()
  return (
    <View testID="profile-communities" style={styles.section}>
      <Text style={styles.heading}>Communities</Text>
      {communities !== undefined && communities.owned.length + communities.joined.length === 0 && (
        <Text style={styles.hint}>Start a Community and add your Mutuals.</Text>
      )}
      {communities !== undefined && communities.owned.length > 0 && <Text style={styles.subheading}>Owned</Text>}
      {communities?.owned.map((community) => <CommunityRow key={community.id} community={community} />)}
      {communities !== undefined && communities.joined.length > 0 && <Text style={styles.subheading}>Joined</Text>}
      {communities?.joined.map((community) => <CommunityRow key={community.id} community={community} />)}
      <Pressable testID="profile-create-community" accessibilityRole="button" style={styles.create} onPress={() => router.push('/create-community')}>
        <Text style={styles.createText}>+ Create a Community</Text>
      </Pressable>
    </View>
  )
}

function CommunityRow({ community }: { community: CommunitySummary }) {
  return (
    <Pressable testID={`profile-community-${community.id}`} accessibilityRole="button" style={styles.row} onPress={() => router.push(`/c/${community.id}`)}>
      <CommunityAvatar avatarUrl={community.avatarUrl} name={community.name} size={40} />
      <View style={styles.rowText}>
        <Text style={styles.name}>{community.name}</Text>
        <Text style={styles.hint}>{community.role} · {formatMemberCount(community.memberCount)}</Text>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  section: { alignSelf: 'stretch', gap: 8 },
  heading: { fontSize: 18, fontWeight: '700' },
  subheading: { fontSize: 13, fontWeight: '600', color: '#555', textTransform: 'uppercase' },
  hint: { fontSize: 13, color: '#777' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowText: { flex: 1 },
  name: { fontSize: 16, fontWeight: '600' },
  create: { paddingVertical: 8 },
  createText: { fontSize: 15, fontWeight: '600', color: '#111' },
})
