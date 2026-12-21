import { POSTER_CATEGORIES, type PosterCategory } from '@partiful-clone/shared'
import { useState } from 'react'
import { FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { eventStyles } from '@/features/events/event-styles'
import type { CoverChoice } from './cover-choice'
import { pickCoverImage } from './cover-image-picker'
import { POSTER_IMAGES } from './poster-images'
import { findPosters } from './poster-search'

interface CoverPickerProps {
  isVisible: boolean
  onClose: () => void
  onChoose: (choice: CoverChoice) => void
}

/**
 * The Cover picker: the bundled Poster library under category tabs, with search, and an upload of the Host's
 * own image. The GIFs side of the Posters / GIFs toggle stays off until GIFs come with Giphy.
 */
export function CoverPicker({ isVisible, onClose, onChoose }: CoverPickerProps) {
  const [category, setCategory] = useState<PosterCategory>('Trending')
  const [query, setQuery] = useState('')
  const posters = findPosters({ category, query })

  function choose(choice: CoverChoice) {
    onChoose(choice)
    onClose()
  }

  async function upload() {
    const image = await pickCoverImage()
    if (image !== undefined) choose({ kind: 'Upload', image })
  }

  return (
    <Modal visible={isVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.heading}>Choose a cover</Text>
          <Pressable testID="cover-picker-close" accessibilityRole="button" onPress={onClose}><Text style={styles.close}>Done</Text></Pressable>
        </View>

        <View style={styles.toggle}>
          <View testID="cover-picker-posters" style={[styles.toggleOption, styles.toggleSelected]}>
            <Text style={[styles.toggleText, styles.toggleTextSelected]}>Posters</Text>
          </View>
          <View testID="cover-picker-gifs" accessibilityState={{ disabled: true }} style={[styles.toggleOption, eventStyles.disabled]}>
            <Text style={styles.toggleText}>GIFs</Text>
          </View>
        </View>

        <TextInput
          testID="cover-picker-search" style={eventStyles.input} placeholder="Search posters" value={query} onChangeText={setQuery}
          autoCorrect={false} clearButtonMode="while-editing"
        />

        {query.trim() === '' && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={eventStyles.tabs} style={styles.tabs}>
            {POSTER_CATEGORIES.map((each) => (
              <Pressable
                key={each} testID={`cover-category-${each}`} accessibilityRole="tab" accessibilityState={{ selected: each === category }}
                style={[eventStyles.tab, each === category && eventStyles.tabSelected]} onPress={() => setCategory(each)}
              >
                <Text style={[eventStyles.tabText, each === category && eventStyles.tabTextSelected]}>{each}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        <FlatList
          data={posters}
          keyExtractor={(poster) => poster.id}
          numColumns={3}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.grid}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<Text style={eventStyles.hint}>No posters match “{query.trim()}”.</Text>}
          renderItem={({ item: poster }) => (
            <Pressable
              testID={`poster-${poster.id}`} accessibilityRole="button" accessibilityLabel={poster.title} style={styles.poster}
              onPress={() => choose({ kind: 'Poster', posterId: poster.id })}
            >
              <Image source={POSTER_IMAGES[poster.id]} style={styles.posterImage} />
              <Text style={styles.posterTitle} numberOfLines={1}>{poster.title}</Text>
            </Pressable>
          )}
        />

        <Pressable testID="cover-upload" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={upload}>
          <Text style={eventStyles.secondaryButtonText}>Upload your own</Text>
        </Pressable>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  sheet: { flex: 1, padding: 20, gap: 12, backgroundColor: '#fff' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heading: { fontSize: 20, fontWeight: '700' },
  close: { fontSize: 16, fontWeight: '600', color: '#111' },
  toggle: { flexDirection: 'row', alignSelf: 'center', borderRadius: 999, padding: 4, backgroundColor: '#eee' },
  toggleOption: { borderRadius: 999, paddingHorizontal: 18, paddingVertical: 6 },
  toggleSelected: { backgroundColor: '#111' },
  toggleText: { fontSize: 14, fontWeight: '600', color: '#111' },
  toggleTextSelected: { color: '#fff' },
  tabs: { flexGrow: 0 },
  grid: { gap: 12, paddingBottom: 12 },
  row: { gap: 12 },
  poster: { flex: 1 / 3, gap: 4 },
  posterImage: { width: '100%', aspectRatio: 4 / 5, borderRadius: 10, backgroundColor: '#eee' },
  posterTitle: { fontSize: 12, color: '#555' },
})
