import { Pressable, Text, View } from 'react-native'
import { authStyles } from '@/features/auth/auth-styles'
import { profileStyles } from './profile-styles'

interface SetupPromptProps {
  /** Prefixes the testIDs of the prompt's buttons, e.g. `contacts-prompt-accept`. */
  testID: string
  title: string
  subtitle: string
  acceptLabel: string
  skipLabel: string
  onAccept(): void
  onSkip(): void
}

/** One skippable prompt after profile setup: a title, a reason, and accept or skip. */
export function SetupPrompt({ testID, title, subtitle, acceptLabel, skipLabel, onAccept, onSkip }: SetupPromptProps) {
  return (
    <View testID={testID} style={profileStyles.centered}>
      <Text style={profileStyles.title}>{title}</Text>
      <Text style={profileStyles.subtitle}>{subtitle}</Text>
      <Pressable testID={`${testID}-accept`} accessibilityRole="button" style={authStyles.primaryButton} onPress={onAccept}>
        <Text style={authStyles.primaryButtonText}>{acceptLabel}</Text>
      </Pressable>
      <Pressable testID={`${testID}-skip`} accessibilityRole="button" style={authStyles.secondaryButton} onPress={onSkip}>
        <Text style={authStyles.secondaryButtonText}>{skipLabel}</Text>
      </Pressable>
    </View>
  )
}
