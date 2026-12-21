import * as Contacts from 'expo-contacts'
import { router } from 'expo-router'
import { SetupPrompt } from './setup-prompt'

const next = () => router.push('/profile-setup/notifications')

/** Asks for the contacts permission, used to match contacts to Users by phone number. Skippable. */
export function ContactsPromptScreen() {
  async function allow() {
    await Contacts.requestPermissionsAsync()
    next()
  }

  return (
    <SetupPrompt
      testID="contacts-prompt" title="Find your contacts"
      subtitle="Allow access to your contacts to see which of them are already Users and invite them to your Events."
      acceptLabel="Allow contacts" skipLabel="Not now" onAccept={allow} onSkip={next}
    />
  )
}
