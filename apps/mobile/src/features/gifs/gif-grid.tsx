import type { Gif } from '@partiful-clone/shared'
import { FlatList, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { eventStyles } from '@/features/events/event-styles'
import { useGifSearch } from './use-gifs'

/** A Giphy search field over a grid of the matching GIFs (trending ones for no search); tapping one picks it. */
export function GifGrid({ query, onQueryChange, isActive, onPick }: {
  query: string
  onQueryChange: (query: string) => void
  /** Searches only while the grid is shown. */
  isActive: boolean
  onPick: (gif: Gif) => void
}) {
  const { gifs, message } = useGifSearch(query, isActive)

  return (
    <View style={styles.container}>
      <TextInput
        testID="gif-search" style={eventStyles.input} placeholder="Search GIFs" value={query} onChangeText={onQueryChange}
        autoCorrect={false} clearButtonMode="while-editing"
      />
      {message !== undefined && <Text testID="gif-search-error" style={eventStyles.error}>{message}</Text>}
      <FlatList
        data={gifs}
        keyExtractor={(gif) => gif.id}
        numColumns={2}
        columnWrapperStyle={styles.row}
        contentContainerStyle={styles.grid}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item: gif }) => (
          <Pressable testID={`gif-${gif.id}`} accessibilityRole="button" accessibilityLabel="GIF" style={styles.cell} onPress={() => onPick(gif)}>
            <Image source={{ uri: gif.previewUrl }} style={[styles.image, { aspectRatio: gif.width / gif.height }]} />
          </Pressable>
        )}
      />
      <Text style={styles.attribution}>Powered by GIPHY</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, gap: 12 },
  grid: { gap: 8, paddingBottom: 12 },
  row: { gap: 8 },
  cell: { flex: 1 / 2 },
  image: { width: '100%', borderRadius: 8, backgroundColor: '#eee' },
  attribution: { fontSize: 11, color: '#888', textAlign: 'center' },
})
