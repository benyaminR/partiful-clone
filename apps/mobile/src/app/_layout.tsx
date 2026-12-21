import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SessionProvider, useSession } from '@/features/auth/session-provider'
import { useOpenDeferredLink } from '@/features/links/use-open-deferred-link'

export default function RootLayout() {
  return (
    <SessionProvider>
      <RootNavigator />
      <StatusBar style="auto" />
    </SessionProvider>
  )
}

/**
 * Signed-out Users only reach Get Started, Sign up and Log in; signed-in Users only the tabs and Events.
 * An Event link opened while signed out opens once the User has signed up or logged in.
 */
function RootNavigator() {
  const { stage } = useSession()
  useOpenDeferredLink(stage.status)
  if (stage.status === 'restoring') return null

  const isSignedIn = stage.status === 'signed-in'
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={isSignedIn} redirectTo="get-started">
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="e/[id]" options={{ headerShown: true, title: 'Event', headerBackTitle: 'Back' }} />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn} redirectTo="(tabs)">
        <Stack.Screen name="get-started" />
        <Stack.Screen name="sign-up" options={{ headerShown: true, title: 'Sign up' }} />
        <Stack.Screen name="log-in" options={{ headerShown: true, title: 'Log in' }} />
      </Stack.Protected>
    </Stack>
  )
}
