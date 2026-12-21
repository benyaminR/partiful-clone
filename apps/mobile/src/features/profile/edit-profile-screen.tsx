import { router } from 'expo-router'
import { useSession } from '@/features/auth/session-provider'
import { ProfileForm } from './profile-form'

/** Edit profile: the same fields as profile setup, any time later. */
export function EditProfileScreen() {
  const { profile } = useSession()
  if (profile === undefined) return null
  return <ProfileForm profile={profile} submitLabel="Save" onSaved={() => router.back()} />
}
