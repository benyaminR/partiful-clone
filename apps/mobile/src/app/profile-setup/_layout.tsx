import { Stack } from 'expo-router'

/** Profile setup after sign up, then the contacts, notifications and first-Event prompts. No way back to sign up. */
export default function ProfileSetupLayout() {
  return <Stack screenOptions={{ headerShown: false, gestureEnabled: false }} />
}
