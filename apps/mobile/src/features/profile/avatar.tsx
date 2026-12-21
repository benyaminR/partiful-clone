import { Image, StyleSheet, Text, View } from 'react-native'
import { API_URL } from '@/features/health/api-url'

interface AvatarProps {
  avatarUrl: string | null
  /** Shown as initials while the User has no photo. */
  firstName: string | null
  lastName: string | null
  size?: number
}

/** A User's profile photo, or their initials when they have none. */
export function Avatar({ avatarUrl, firstName, lastName, size = 96 }: AvatarProps) {
  const shape = { width: size, height: size, borderRadius: size / 2 }
  if (avatarUrl !== null) {
    return <Image testID="avatar-photo" source={{ uri: `${API_URL}${avatarUrl}` }} style={[styles.avatar, shape]} />
  }
  const initials = `${firstName?.[0] ?? ''}${lastName?.[0] ?? ''}`.toUpperCase()
  return (
    <View testID="avatar-initials" style={[styles.avatar, styles.placeholder, shape]}>
      <Text style={[styles.initials, { fontSize: size / 2.5 }]}>{initials}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  avatar: { backgroundColor: '#eee' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#555', fontWeight: '600' },
})
