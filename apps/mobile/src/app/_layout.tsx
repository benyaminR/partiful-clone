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
  const { stage } = useSession()
  if (stage.status === 'restoring') return null

  const isSignedIn = stage.status === 'signed-in'
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={isSignedIn} redirectTo="get-started">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="e/[id]/index" options={{ headerShown: true, title: 'Event', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/edit" options={{ headerShown: true, title: 'Edit Event', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/settings" options={{ headerShown: true, title: 'Event Settings', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/help-support" options={{ headerShown: true, title: 'Help/Support', headerBackTitle: 'Back' }} />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn} redirectTo="(tabs)">
        <Stack.Screen name="get-started" />
        <Stack.Screen name="sign-up" options={{ headerShown: true, title: 'Sign up' }} />
        <Stack.Screen name="log-in" options={{ headerShown: true, title: 'Log in' }} />
      </Stack.Protected>
    </Stack>
  )
}
