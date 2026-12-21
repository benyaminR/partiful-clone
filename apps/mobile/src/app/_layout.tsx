import { Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { SessionProvider, useSession } from '@/features/auth/session-provider'
import { useTitleFonts } from '@/features/events/title-fonts'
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
 * Signed-out Users only reach Get Started, Sign up and Log in. Signed-in Users without a name only
 * reach profile setup and its prompts; everyone else reaches the tabs and Events.
 * An Event link, Cohost Link, Album Link, Card Link or Community Link opened while signed out opens once the User has signed up or logged in.
 */
function RootNavigator() {
  const { stage } = useSession()
  useOpenDeferredLink(stage.status)
  const areTitleFontsReady = useTitleFonts()
  if (stage.status === 'restoring' || !areTitleFontsReady) return null

  const isSignedIn = stage.status === 'signed-in'
  const isSettingUpProfile = isSignedIn && stage.isSettingUpProfile
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={isSettingUpProfile} redirectTo="(tabs)">
        <Stack.Screen name="profile-setup" />
      </Stack.Protected>
      <Stack.Protected guard={isSignedIn && !isSettingUpProfile} redirectTo={isSignedIn ? 'profile-setup' : 'get-started'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="e/[id]/index" options={{ headerShown: true, title: 'Event', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/edit" options={{ headerShown: true, title: 'Edit Event', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/settings" options={{ headerShown: true, title: 'Event Settings', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/approval-queue" options={{ headerShown: true, title: 'Approval Queue', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/blast" options={{ headerShown: true, title: 'Blast', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/help-support" options={{ headerShown: true, title: 'Help/Support', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/rsvp-options" options={{ headerShown: true, title: 'RSVP Options', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/chip-in" options={{ headerShown: true, title: 'Chip In', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/tickets" options={{ headerShown: true, title: 'Tickets', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/invite" options={{ headerShown: true, title: 'Invite', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/manage-hosts" options={{ headerShown: true, title: 'Manage Hosts', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/auto-reminders" options={{ headerShown: true, title: 'Auto-Reminders', headerBackTitle: 'Back' }} />
        <Stack.Screen name="album/[id]" options={{ headerShown: true, title: 'Photo Album', headerBackTitle: 'Back' }} />
        <Stack.Screen name="u/[id]" options={{ headerShown: true, title: 'Profile', headerBackTitle: 'Back' }} />
        <Stack.Screen name="card/[id]" options={{ headerShown: true, title: 'Card', headerBackTitle: 'Back' }} />
        <Stack.Screen name="new-card" options={{ headerShown: true, title: 'New Card', headerBackTitle: 'Back' }} />
        <Stack.Screen name="cohost/[token]" options={{ headerShown: true, title: 'Cohost', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/display-and-privacy" options={{ headerShown: true, title: 'Display & Privacy', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/linked-community" options={{ headerShown: true, title: 'Community', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/guests" options={{ headerShown: true, title: 'Guest List', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/questionnaire" options={{ headerShown: true, title: 'Questionnaire', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/questionnaire-responses" options={{ headerShown: true, title: 'Questionnaire responses', headerBackTitle: 'Back' }} />
        <Stack.Screen name="e/[id]/flyer" options={{ headerShown: true, title: 'Flyer', headerBackTitle: 'Back' }} />
        <Stack.Screen name="create-community" options={{ headerShown: true, title: 'Create Community', headerBackTitle: 'Back' }} />
        <Stack.Screen name="c/[id]/index" options={{ headerShown: true, title: 'Community', headerBackTitle: 'Back' }} />
        <Stack.Screen name="c/[id]/members" options={{ headerShown: true, title: 'Community Members', headerBackTitle: 'Back' }} />
        <Stack.Screen name="c/[id]/add-members" options={{ headerShown: true, title: 'Add members', headerBackTitle: 'Back' }} />
        <Stack.Screen name="c/[id]/rooms/[roomId]" options={{ headerShown: true, title: 'Room', headerBackTitle: 'Back' }} />
        <Stack.Screen name="edit-profile" options={{ headerShown: true, title: 'Edit profile' }} />
        <Stack.Screen name="settings/index" options={{ headerShown: true, title: 'Settings', headerBackTitle: 'Back' }} />
        <Stack.Screen name="settings/calendar-sync" options={{ headerShown: true, title: 'Calendar Sync', headerBackTitle: 'Back' }} />
        <Stack.Screen name="settings/block-list" options={{ headerShown: true, title: 'Block List', headerBackTitle: 'Back' }} />
        <Stack.Screen name="settings/opt-out-list" options={{ headerShown: true, title: 'Opt-Out List', headerBackTitle: 'Back' }} />
        <Stack.Screen name="settings/accessibility" options={{ headerShown: true, title: 'Accessibility', headerBackTitle: 'Back' }} />
        <Stack.Screen name="settings/language" options={{ headerShown: true, title: 'Language', headerBackTitle: 'Back' }} />
        <Stack.Screen name="settings/app-icon" options={{ headerShown: true, title: 'App Icon', headerBackTitle: 'Back' }} />
        <Stack.Screen name="settings/help" options={{ headerShown: true, title: 'Help', headerBackTitle: 'Back' }} />
        <Stack.Screen name="settings/about" options={{ headerShown: true, title: 'About', headerBackTitle: 'Back' }} />
        <Stack.Screen name="notifications" options={{ headerShown: true, title: 'Notifications', headerBackTitle: 'Back' }} />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn} redirectTo="(tabs)">
        <Stack.Screen name="get-started" />
        <Stack.Screen name="sign-up" options={{ headerShown: true, title: 'Sign up' }} />
        <Stack.Screen name="log-in" options={{ headerShown: true, title: 'Log in' }} />
      </Stack.Protected>
    </Stack>
  )
}
