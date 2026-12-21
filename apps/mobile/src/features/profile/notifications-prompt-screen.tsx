import { router } from 'expo-router'
import { SetupPrompt } from './setup-prompt'

const next = () => router.push('/profile-setup/first-event')

/**
 * Offers Notifications. Delivery is mocked (ADR-0003): Notifications only reach the in-app inbox,
 * so there is no device permission to ask for and both answers move on.
 */
export function NotificationsPromptScreen() {
  return (
    <SetupPrompt
      testID="notifications-prompt" title="Stay in the loop"
      subtitle="Get a Notification when Hosts send a Blast, your RSVP is approved, or an Event changes."
      acceptLabel="Turn on notifications" skipLabel="Not now" onAccept={next} onSkip={next}
    />
  )
}
