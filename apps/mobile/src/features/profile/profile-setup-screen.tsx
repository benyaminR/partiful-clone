import { router } from 'expo-router'
import { Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { ProfileForm } from './profile-form'
import { profileStyles } from './profile-styles'

/** After sign up: the User sets up their profile before the contacts, notifications and first-Event prompts. */
export function ProfileSetupScreen() {
  const { profile } = useSession()
  if (profile === undefined) return null
  return (
    <View style={{ flex: 1, backgroundColor: '#fff' }}>
      <View style={{ paddingTop: 72, paddingHorizontal: 24, gap: 8 }}>
        <Text style={profileStyles.title}>Set up your profile</Text>
        <Text style={profileStyles.subtitle}>Let your Guests know who's hosting.</Text>
      </View>
      <ProfileForm profile={profile} submitLabel="Continue" onSaved={() => router.push('/profile-setup/contacts')} />
    </View>
  )
}
