import { Image, StyleSheet, Text, View } from 'react-native'
import { API_URL } from '@/features/health/api-url'

/** A Community's avatar, or the first letter of its name while it has none. */
export function CommunityAvatar({ avatarUrl, name, size = 72 }: { avatarUrl: string | null, name: string, size?: number }) {
  const shape = { width: size, height: size, borderRadius: size / 4 }
  if (avatarUrl !== null) {
    return <Image testID="community-avatar-photo" source={{ uri: `${API_URL}${avatarUrl}` }} style={[styles.avatar, shape]} />
  }
  return (
    <View testID="community-avatar-initial" style={[styles.avatar, styles.placeholder, shape]}>
      <Text style={[styles.initial, { fontSize: size / 2.2 }]}>{name.trim()[0]?.toUpperCase() ?? ''}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  avatar: { backgroundColor: '#eee' },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#555', fontWeight: '700' },
})
