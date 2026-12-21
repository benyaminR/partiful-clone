import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { API_URL } from '@/features/health/api-url'
import { logIn } from './auth-api'
import { readLogInInput } from './auth-input'
import { authStyles } from './auth-styles'
import { useSession } from './session-provider'

/** A returning User logs in with email and password. */
export function LogInScreen() {
  const { startSession } = useSession()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState<string>()
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function submit() {
    const input = readLogInInput({ email, password })
    if (!input.isValid) return setMessage(input.message)

    setIsSubmitting(true)
    const result = await logIn(API_URL, input.request)
    setIsSubmitting(false)
    if (!result.isSignedIn) return setMessage(result.message)
    await startSession(result.session)
  }

  return (
    <View style={authStyles.screen}>
      <TextInput
        testID="log-in-email" style={authStyles.input} placeholder="Email" value={email} onChangeText={setEmail}
        autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="emailAddress"
      />
      <TextInput
        testID="log-in-password" style={authStyles.input} placeholder="Password" value={password}
        onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password"
      />
      {message !== undefined && <Text testID="log-in-error" style={authStyles.error}>{message}</Text>}
      <Pressable
        testID="log-in-submit" accessibilityRole="button" disabled={isSubmitting}
        style={[authStyles.primaryButton, isSubmitting && authStyles.disabled]} onPress={submit}
      >
        <Text style={authStyles.primaryButtonText}>Log in</Text>
      </Pressable>
    </View>
  )
}
