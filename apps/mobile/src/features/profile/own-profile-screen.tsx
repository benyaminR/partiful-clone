import { profileLink } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { Alert, Pressable, ScrollView, Share, StyleSheet, Text } from 'react-native'
import { authStyles } from '@/features/auth/auth-styles'
import { YourCardsSection } from '@/features/cards/your-cards-section'
import { MyCommunitiesSection } from '@/features/communities/my-communities-section'
import { Avatar } from './avatar'
import { formatBirthday } from './birthday'
import { MutualsSection } from './mutuals-section'
import { formatJoinDate, profileShare } from './profile-share'
import { useOwnProfile } from './use-own-profile'

/**
 * The Profile tab: the signed-in User's avatar, name, birthday month and day and join date, their Communities, with Edit profile,
 * Share profile, Mutuals and Your Cards, and the Settings gear.
 */
export function OwnProfileScreen() {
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
      <Pressable testID="settings" accessibilityRole="button" accessibilityLabel="Settings" hitSlop={12} style={styles.settings} onPress={() => router.push('/settings')}>
        <Text style={styles.settingsIcon}>⚙︎</Text>
      </Pressable>
      {profile !== undefined && (
        <>
          <Avatar avatarUrl={profile.avatarUrl} firstName={profile.firstName} lastName={profile.lastName} />
          <Text testID="profile-name" style={styles.name}>{`${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim()}</Text>
          {profile.birthday !== null && <Text testID="profile-birthday" style={styles.detail}>🎂 {formatBirthday(profile.birthday)}</Text>}
          <Text testID="profile-joined" style={styles.detail}>{formatJoinDate(profile.joinedAt)}</Text>
          <Text style={styles.detail}>{profile.email}</Text>
        </>
      )}
      {profile !== undefined && <MyCommunitiesSection />}
      {message !== undefined && <Text testID="profile-error" style={authStyles.error}>{message}</Text>}
      <Pressable testID="edit-profile" accessibilityRole="button" style={[authStyles.primaryButton, styles.button]} onPress={() => router.push('/edit-profile')}>
        <Text style={authStyles.primaryButtonText}>Edit profile</Text>
      </Pressable>
      <Pressable testID="share-profile" accessibilityRole="button" style={[authStyles.secondaryButton, styles.button]} onPress={share}>
        <Text style={authStyles.secondaryButtonText}>Share profile</Text>
      </Pressable>
      <MutualsSection />
      <YourCardsSection />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24, backgroundColor: '#fff' },
  name: { fontSize: 24, fontWeight: '700' },
  detail: { fontSize: 15, color: '#555' },
  button: { alignSelf: 'stretch' },
  settings: { alignSelf: 'flex-end' },
  settingsIcon: { fontSize: 26, color: '#555' },
})
