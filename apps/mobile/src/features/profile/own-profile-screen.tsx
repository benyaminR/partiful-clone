import { profileLink } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import { authStyles } from '@/features/auth/auth-styles'
import { useSession } from '@/features/auth/session-provider'
import { YourCardsSection } from '@/features/cards/your-cards-section'
import { eventStyles } from '@/features/events/event-styles'
import { Avatar } from './avatar'
import { formatBirthday } from './birthday'
import { MutualsSection } from './mutuals-section'
import { formatJoinDate, profileShare } from './profile-share'
import { useOwnProfile } from './use-own-profile'

/**
 * The Profile tab: the signed-in User's avatar, name, birthday month and day and join date, with Edit profile, Share profile,
 * Calendar Sync, Communities, Mutuals, Your Cards and Log out.
 */
export function OwnProfileScreen() {
  const { logOut } = useSession()
  const { profile, message } = useOwnProfile()

  async function share() {
    if (profile === undefined) return
    try {
      await Share.share(profileShare({ ...profile, link: profileLink(profile.id) }))
    } catch {
      Alert.alert('Couldn\'t open the share sheet', 'Try again.')
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.screen}>
      {profile !== undefined && (
        <>
          <Avatar avatarUrl={profile.avatarUrl} firstName={profile.firstName} lastName={profile.lastName} />
          <Text testID="profile-name" style={styles.name}>{`${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim()}</Text>
          {profile.birthday !== null && <Text testID="profile-birthday" style={styles.detail}>🎂 {formatBirthday(profile.birthday)}</Text>}
          <Text testID="profile-joined" style={styles.detail}>{formatJoinDate(profile.joinedAt)}</Text>
          <Text style={styles.detail}>{profile.email}</Text>
        </>
      )}
      {message !== undefined && <Text testID="profile-error" style={authStyles.error}>{message}</Text>}
      <Pressable testID="edit-profile" accessibilityRole="button" style={[authStyles.primaryButton, styles.button]} onPress={() => router.push('/edit-profile')}>
        <Text style={authStyles.primaryButtonText}>Edit profile</Text>
      </Pressable>
      <Pressable testID="share-profile" accessibilityRole="button" style={[authStyles.secondaryButton, styles.button]} onPress={share}>
        <Text style={authStyles.secondaryButtonText}>Share profile</Text>
      </Pressable>
      <Pressable testID="calendar-sync" accessibilityRole="button" style={[authStyles.secondaryButton, styles.button]} onPress={() => router.push('/settings/calendar-sync')}>
        <Text style={authStyles.secondaryButtonText}>Calendar Sync</Text>
      </Pressable>
      <View testID="profile-communities" style={[eventStyles.card, styles.button]}>
        <Text style={eventStyles.cardTitle}>Communities</Text>
        <Text style={eventStyles.hint}>The Communities you own or joined will show here.</Text>
      </View>
      <MutualsSection />
      <YourCardsSection />
      <Pressable testID="log-out" accessibilityRole="button" style={styles.logOut} onPress={logOut}>
        <Text style={styles.logOutText}>Log out</Text>
      </Pressable>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: '#fff' },
  name: { fontSize: 24, fontWeight: '700' },
  detail: { fontSize: 15, color: '#555' },
  button: { alignSelf: 'stretch' },
  logOut: { borderWidth: 1, borderColor: '#cf222e', borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10 },
  logOutText: { color: '#cf222e', fontSize: 16, fontWeight: '600' },
})
