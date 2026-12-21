import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { API_URL } from '@/features/health/api-url'
import { signUp } from './auth-api'
import { readSignUpInput } from './auth-input'
import { authStyles } from './auth-styles'
import { useSession } from './session-provider'

/** A new User signs up with email, password and Terms consent. */
export function SignUpScreen() {
  const { startSession } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [message, setMessage] = useState<string>()
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function submit() {
    const input = readSignUpInput({ email, password, acceptedTerms })
    if (!input.isValid) return setMessage(input.message)

    setIsSubmitting(true)
    const result = await signUp(API_URL, input.request)
    setIsSubmitting(false)
    if (!result.isSignedIn) return setMessage(result.message)
    await startSession(result.session)
  }

  return (
    <View style={authStyles.screen}>
      <TextInput
        testID="sign-up-email" style={authStyles.input} placeholder="Email" value={email} onChangeText={setEmail}
        autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress"
      />
      <TextInput
        testID="sign-up-password" style={authStyles.input} placeholder="Password (at least 8 characters)" value={password}
        onChangeText={setPassword} secureTextEntry autoComplete="new-password" textContentType="newPassword"
      />
      <Pressable
        testID="sign-up-terms" style={authStyles.checkboxRow} onPress={() => setAcceptedTerms(!acceptedTerms)}
        accessibilityRole="checkbox" accessibilityState={{ checked: acceptedTerms }}
      >
        <View style={[authStyles.checkbox, acceptedTerms && authStyles.checkboxChecked]}>
          {acceptedTerms && <Text style={authStyles.checkmark}>✓</Text>}
        </View>
        <Text style={authStyles.checkboxLabel}>I agree to the Terms of Service and Privacy Policy</Text>
      </Pressable>
      {message !== undefined && <Text testID="sign-up-error" style={authStyles.error}>{message}</Text>}
      <Pressable
        testID="sign-up-submit" accessibilityRole="button" disabled={isSubmitting}
        style={[authStyles.primaryButton, isSubmitting && authStyles.disabled]} onPress={submit}
      >
        <Text style={authStyles.primaryButtonText}>Sign up</Text>
      </Pressable>
    </View>
  )
}
