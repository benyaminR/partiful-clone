import { Pressable, StyleSheet, Text } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { PlaceholderScreen } from '@/features/placeholder-screen'

export default function ProfileScreen() {
  const { state, logOut } = useSession()
  return (
    <PlaceholderScreen title="Profile">
      {state.status === 'signed-in' && <Text>{state.session.user.email}</Text>}
      <Pressable testID="log-out" accessibilityRole="button" style={styles.logOut} onPress={logOut}>
        <Text style={styles.logOutText}>Log out</Text>
      </Pressable>
    </PlaceholderScreen>
  )
}

const styles = StyleSheet.create({
  logOut: { borderWidth: 1, borderColor: '#cf222e', borderRadius: 999, paddingHorizontal: 20, paddingVertical: 10 },
  logOutText: { color: '#cf222e', fontSize: 16, fontWeight: '600' },
})
