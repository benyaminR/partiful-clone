import type { ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

/** A tab's stand-in until the ticket that builds it lands. */
export function PlaceholderScreen({ title, children }: { title: string, children?: ReactNode }) {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>{title}</Text>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  title: { fontSize: 24, fontWeight: '600' },
})
