import { router } from 'expo-router'
import { Pressable, ScrollView, StyleSheet, Text } from 'react-native'
import { authStyles } from '@/features/auth/auth-styles'
import { useSession } from '@/features/auth/session-provider'
import { YourCardsSection } from '@/features/cards/your-cards-section'
import { MyCommunitiesSection } from '@/features/communities/my-communities-section'
import { Avatar } from './avatar'
import { formatBirthday } from './birthday'
import { useOwnProfile } from './use-own-profile'

/** The Profile tab: the signed-in User's avatar, name and birthday month, their Communities, with Edit profile, Calendar Sync, Your Cards and Log out. */
export function OwnProfileScreen() {
  const { logOut } = useSession()
  const { profile, message } = useOwnProfile()
  return (
    <ScrollView contentContainerStyle={styles.screen}>
      {profile !== undefined && (
        <>
          <Avatar avatarUrl={profile.avatarUrl} firstName={profile.firstName} lastName={profile.lastName} />
          <Text testID="profile-name" style={styles.name}>{`${profile.firstName ?? ''} ${profile.lastName ?? ''}`.trim()}</Text>
          {profile.birthday !== null && <Text testID="profile-birthday" style={styles.detail}>🎂 {formatBirthday(profile.birthday)}</Text>}
          <Text style={styles.detail}>{profile.email}</Text>
        </>
      )}
      {profile !== undefined && <MyCommunitiesSection />}
      {message !== undefined && <Text testID="profile-error" style={authStyles.error}>{message}</Text>}
      <Pressable testID="edit-profile" accessibilityRole="button" style={[authStyles.primaryButton, styles.button]} onPress={() => router.push('/edit-profile')}>
        <Text style={authStyles.primaryButtonText}>Edit profile</Text>
      </Pressable>
      <Pressable testID="calendar-sync" accessibilityRole="button" style={[authStyles.secondaryButton, styles.button]} onPress={() => router.push('/settings/calendar-sync')}>
        <Text style={authStyles.secondaryButtonText}>Calendar Sync</Text>
      </Pressable>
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
