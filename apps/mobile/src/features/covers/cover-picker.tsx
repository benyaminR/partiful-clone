import { POSTER_CATEGORIES, type PosterCategory } from '@partiful-clone/shared'
import { useState } from 'react'
import { FlatList, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { eventStyles } from '@/features/events/event-styles'
import { GifGrid } from '@/features/gifs/gif-grid'
import { useIsGifPickerAvailable } from '@/features/gifs/use-gifs'
import type { PickedCover } from './picked-cover'
import { pickCoverImage } from './cover-image-picker'
import { POSTER_IMAGES } from './poster-images'
import { findPosters } from './poster-search'

interface CoverPickerProps {
  isVisible: boolean
  onClose: () => void
  onPick: (cover: PickedCover) => void
}

/**
 * The Cover picker: the bundled Poster library under category tabs, with search, GIFs from Giphy on the GIFs side of
 * the Posters / GIFs toggle (hidden without a Giphy key), and an upload of the Host's (or Card author's) own image.
 */
export function CoverPicker({ isVisible, onClose, onPick }: CoverPickerProps) {
  const [category, setCategory] = useState<PosterCategory>('Trending')
  const [query, setQuery] = useState('')
  const [gifQuery, setGifQuery] = useState('')
  const [isShowingGifs, setIsShowingGifs] = useState(false)
  const isGifPickerAvailable = useIsGifPickerAvailable()
  const posters = findPosters({ category, query })

  function pick(cover: PickedCover) {
    onPick(cover)
    onClose()
  }

  async function upload() {
    const image = await pickCoverImage()
    if (image !== undefined) pick({ kind: 'Upload', image })
  }

  return (
    <Modal visible={isVisible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.header}>
          <Text style={styles.heading}>Pick a cover</Text>
          <Pressable testID="cover-picker-close" accessibilityRole="button" onPress={onClose}><Text style={styles.close}>Done</Text></Pressable>
        </View>

        {isGifPickerAvailable && (
          <View style={styles.toggle}>
            {([['Posters', false], ['GIFs', true]] as const).map(([label, showsGifs]) => (
              <Pressable
                key={label} testID={`cover-picker-${label.toLowerCase()}`} accessibilityRole="tab" accessibilityState={{ selected: isShowingGifs === showsGifs }}
                style={[styles.toggleOption, isShowingGifs === showsGifs && styles.toggleSelected]} onPress={() => setIsShowingGifs(showsGifs)}
              >
                <Text style={[styles.toggleText, isShowingGifs === showsGifs && styles.toggleTextSelected]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        )}

        {isGifPickerAvailable && isShowingGifs
          ? (
              <GifGrid
                query={gifQuery} onQueryChange={setGifQuery} isActive={isVisible}
                onPick={(gif) => pick({ kind: 'Gif', gifId: gif.id, url: gif.url })}
              />
            )
          : (
              <>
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
                      onPress={() => pick({ kind: 'Poster', posterId: poster.id })}
                    >
                      <Image source={POSTER_IMAGES[poster.id]} style={styles.posterImage} />
                      <Text style={styles.posterTitle} numberOfLines={1}>{poster.title}</Text>
                    </Pressable>
                  )}
                />
              </>
            )}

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
