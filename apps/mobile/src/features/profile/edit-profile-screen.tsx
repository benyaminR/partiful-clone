import { router } from 'expo-router'
import { Text, View } from 'react-native'
import { authStyles } from '@/features/auth/auth-styles'
import { ProfileFields } from './profile-fields'
import { profileStyles } from './profile-styles'
import { useOwnProfile } from './use-own-profile'

/** Edit profile: the same fields as profile setup, any time later. */
export function EditProfileScreen() {
  const { profile, message } = useOwnProfile()
  if (profile === undefined) {
    return (
      <View style={profileStyles.centered}>
        {message !== undefined && <Text testID="profile-error" style={authStyles.error}>{message}</Text>}
      </View>
    )
  }
  return <ProfileFields profile={profile} submitLabel="Save" onSaved={() => router.back()} />
}
