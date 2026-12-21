import type { Gif } from '@partiful-clone/shared'
import { useState } from 'react'
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native'
import { GifGrid } from './gif-grid'

/** The GIF picker of the Comment composer: a sheet to search Giphy and pick a GIF. */
export function GifPicker({ isVisible, onClose, onPick }: { isVisible: boolean, onClose: () => void, onPick: (gif: Gif) => void }) {
  const [query, setQuery] = useState('')

  return (
    <Modal visible={isVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.heading}>Pick a GIF</Text>
          <Pressable testID="gif-picker-close" accessibilityRole="button" onPress={onClose}><Text style={styles.close}>Cancel</Text></Pressable>
        </View>
        <GifGrid
          query={query} onQueryChange={setQuery} isActive={isVisible}
          onPick={(gif) => {
            onPick(gif)
            onClose()
          }}
        />
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  sheet: { flex: 1, padding: 20, gap: 12, backgroundColor: '#fff' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 20, fontWeight: '700' },
  close: { fontSize: 16, fontWeight: '600', color: '#111' },
})
