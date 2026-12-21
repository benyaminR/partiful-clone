import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { authStyles } from './auth-styles'

/** The splash every signed-out User lands on: Sign up or Log in. */
export function GetStartedScreen() {
  return (
    <View style={authStyles.screen}>
      <Text style={authStyles.title}>Partiful Clone</Text>
      <Text style={authStyles.subtitle}>Throw an Event your Guests will remember.</Text>
      <Pressable testID="get-started" accessibilityRole="button" style={authStyles.primaryButton} onPress={() => router.push('/sign-up')}>
        <Text style={authStyles.primaryButtonText}>Get started</Text>
      </Pressable>
      <Pressable testID="go-to-log-in" accessibilityRole="button" style={authStyles.secondaryButton} onPress={() => router.push('/log-in')}>
        <Text style={authStyles.secondaryButtonText}>Log in</Text>
      </Pressable>
    </View>
  )
}
