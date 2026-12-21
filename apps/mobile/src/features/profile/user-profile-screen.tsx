import type { Event, UserProfile } from '@partiful-clone/shared'
import { Redirect, router, Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { CoverImage } from '@/features/covers/cover-image'
import { eventTimeLabel } from '@/features/events/date-poll-input'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { blockUser, unblockUser } from '@/features/settings/safety-api'
import { Avatar } from './avatar'
import { formatBirthday } from './birthday'
import { formatJoinDate, profileShare } from './profile-share'
import { fetchUpcomingPublicEvents, fetchUserProfile, followUser, unfollowUser } from './user-profile-api'

/**
 * Another User's profile, opened from a Profile Link or an Event's Host: avatar, name, birthday month and day, join date,
 * Follower counts with Follow / Following, Share profile, the upcoming Public Events they host, and Block / Unblock. The signed-in User's
 * own Profile Link opens the Profile tab.
 */
export function UserProfileScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch, profile: ownProfile } = useSession()
  const [profile, setProfile] = useState<UserProfile>()
  const [events, setEvents] = useState<Event[]>()
  const [message, setMessage] = useState<string>()
  const [isUpdatingFollow, setIsUpdatingFollow] = useState(false)
  const isOwnProfile = ownProfile?.id === id

  useEffect(() => {
    if (isOwnProfile) return
    let isMounted = true
    fetchUserProfile(API_URL, id, authorizedFetch).then((result) => {
      if (!isMounted) return
      if (result.isOk) setProfile(result.profile)
      else setMessage(result.message)
    })
    fetchUpcomingPublicEvents(API_URL, id, authorizedFetch).then((result) => {
      if (isMounted && result.isOk) setEvents(result.events)
    })
    return () => { isMounted = false }
  }, [id, authorizedFetch, isOwnProfile])

  if (isOwnProfile) return <Redirect href="/profile" />

  if (profile === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="user-profile-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  const name = `${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim()

  async function toggleFollow() {
    setIsUpdatingFollow(true)
    const result = await (profile!.viewerFollows ? unfollowUser : followUser)(API_URL, profile!.id, authorizedFetch)
    setIsUpdatingFollow(false)
    if (result.isOk) setProfile(result.profile)
    else Alert.alert('Couldn\'t update Follow', result.message)
  }

  async function changeBlock(blocks: boolean) {
    const result = await (blocks ? blockUser : unblockUser)(API_URL, profile!.id, authorizedFetch)
    if (result.isOk) setProfile({ ...profile!, viewerBlocks: blocks })
    else Alert.alert(blocks ? 'Couldn\'t Block' : 'Couldn\'t unblock', result.message)
  }

  function confirmBlock() {
    Alert.alert(
      `Block ${name === '' ? 'this User' : name}?`,
      'They won\'t be able to see your profile, comment on your Events or invite you.',
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Block', style: 'destructive', onPress: () => changeBlock(true) }],
    )
  }

  async function share() {
    try {
      await Share.share(profileShare(profile!))
    } catch {
      Alert.alert('Couldn\'t open the share sheet', 'Try again.')
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      <Stack.Screen options={{ title: name }} />
      <Avatar avatarUrl={profile.avatarUrl} firstName={profile.firstName} lastName={profile.lastName} />
      <Text testID="user-profile-name" style={styles.name}>{name}</Text>
      {profile.birthday !== null && <Text testID="user-profile-birthday" style={styles.detail}>🎂 {formatBirthday(profile.birthday)}</Text>}
      <Text testID="user-profile-joined" style={styles.detail}>{formatJoinDate(profile.joinedAt)}</Text>
      <FollowCounts profile={profile} />
      <View style={eventStyles.row}>
        <FollowButton viewerFollows={profile.viewerFollows} isUpdating={isUpdatingFollow} onPress={toggleFollow} />
        <Pressable testID="user-profile-share" accessibilityRole="button" style={[eventStyles.secondaryButton, eventStyles.shareButton]} onPress={share}>
          <Text style={eventStyles.secondaryButtonText}>Share profile</Text>
        </Pressable>
      </View>
      <UpcomingPublicEventList events={events} name={name} />
      <Pressable
        testID="user-profile-block" accessibilityRole="button" accessibilityState={{ selected: profile.viewerBlocks }}
        onPress={profile.viewerBlocks ? () => changeBlock(false) : confirmBlock}
      >
        <Text style={styles.block}>{profile.viewerBlocks ? 'Unblock' : 'Block'}</Text>
      </Pressable>
    </ScrollView>
  )
}

/** A User's Follower and Following counts. */
function FollowCounts({ profile }: { profile: UserProfile }) {
  return (
    <View style={styles.counts}>
      <Text testID="user-profile-follower-count" style={styles.detail}>
        <Text style={styles.count}>{profile.followerCount}</Text> {profile.followerCount === 1 ? 'Follower' : 'Followers'}
      </Text>
      <Text testID="user-profile-following-count" style={styles.detail}>
        <Text style={styles.count}>{profile.followingCount}</Text> Following
      </Text>
    </View>
  )
}

/** Follow, or Following once the viewer follows the User. */
function FollowButton({ viewerFollows, isUpdating, onPress }: { viewerFollows: boolean, isUpdating: boolean, onPress: () => void }) {
  return (
    <Pressable
      testID="user-profile-follow" accessibilityRole="button" accessibilityState={{ selected: viewerFollows, busy: isUpdating }}
      disabled={isUpdating} style={[viewerFollows ? eventStyles.secondaryButton : eventStyles.primaryButton, eventStyles.shareButton]}
      onPress={onPress}
    >
      <Text style={viewerFollows ? eventStyles.secondaryButtonText : eventStyles.primaryButtonText}>
        {viewerFollows ? 'Following' : 'Follow'}
      </Text>
    </Pressable>
  )
}

/** The upcoming Public Events the User hosts, each opening its Event page. */
function UpcomingPublicEventList({ events, name }: { events: Event[] | undefined, name: string }) {
  return (
    <View testID="user-profile-events" style={[eventStyles.card, styles.section]}>
      <Text style={eventStyles.cardTitle}>Upcoming Public Events</Text>
      {events?.length === 0 && <Text style={eventStyles.hint}>{name === '' ? 'This User' : name} has no upcoming Public Events.</Text>}
      {events?.map((event) => (
        <Pressable
          key={event.id} testID={`user-profile-event-${event.id}`} accessibilityRole="button" style={eventStyles.cardRow}
          onPress={() => router.push(`/e/${event.id}`)}
        >
          <CoverImage cover={event.cover} style={eventStyles.cardCover} />
          <View style={eventStyles.cardDetails}>
            <Text style={eventStyles.detail} numberOfLines={1}>{event.title}</Text>
            <Text style={eventStyles.hint}>{eventTimeLabel(event)}</Text>
          </View>
        </Pressable>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, alignItems: 'center', gap: 12, padding: 24, backgroundColor: '#fff' },
  name: { fontSize: 24, fontWeight: '700' },
  detail: { fontSize: 15, color: '#555' },
  count: { fontWeight: '700', color: '#111' },
  counts: { flexDirection: 'row', gap: 20 },
  section: { alignSelf: 'stretch' },
  block: { color: '#cf222e', fontSize: 15, fontWeight: '600', paddingVertical: 8 },
})
