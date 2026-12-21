import { useSession } from '@/features/auth/session-provider'
import { SetupPrompt } from './setup-prompt'

/** The last step after sign up: create a first Event, or skip to Home. */
export function FirstEventPromptScreen() {
  const { finishProfileSetup } = useSession()
  return (
    <SetupPrompt
      testID="first-event-prompt" title="Create your first event"
      subtitle="Pick a cover, set a date and invite your Guests in a minute."
      acceptLabel="Create your first event" skipLabel="Skip"
      onAccept={() => finishProfileSetup('create')} onSkip={() => finishProfileSetup('home')}
    />
  )
}
