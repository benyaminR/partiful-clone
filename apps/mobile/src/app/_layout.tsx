import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SessionProvider, useSession } from '@/features/auth/session-provider'

export default function RootLayout() {
  return (
    <SessionProvider>
      <RootNavigator />
      <StatusBar style="auto" />
    </SessionProvider>
  )
}

/** Signed-out Users only reach Get Started, Sign up and Log in; signed-in Users only the tabs. */
function RootNavigator() {
  const { state } = useSession()
  if (state.status === 'restoring') return null

  const isSignedIn = state.status === 'signed-in'
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={isSignedIn} redirectTo="get-started">
        <Stack.Screen name="(tabs)" />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn} redirectTo="(tabs)">
        <Stack.Screen name="get-started" />
        <Stack.Screen name="sign-up" options={{ headerShown: true, title: 'Sign up' }} />
        <Stack.Screen name="log-in" options={{ headerShown: true, title: 'Log in' }} />
      </Stack.Protected>
    </Stack>
  )
}
