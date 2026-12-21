import type { Cover } from '@partiful-clone/shared'
import { Image, StyleSheet, type StyleProp, type ImageStyle } from 'react-native'
import { API_URL } from '@/features/health/api-url'
import type { CoverChoice } from './cover-choice'
import { coverSource } from './cover-source'

interface CoverImageProps {
  cover: Cover | CoverChoice | null
  testID?: string
  style?: StyleProp<ImageStyle>
}

/** An Event's Cover, in the 4:5 shape Posters are drawn in. Renders nothing for an Event without one. */
export function CoverImage({ cover, testID, style }: CoverImageProps) {
  const source = coverSource(cover, API_URL)
  if (source === undefined) return null
  return <Image testID={testID} source={source} style={[styles.cover, style]} resizeMode="cover" accessibilityIgnoresInvertColors />
}

const styles = StyleSheet.create({
  cover: { width: '100%', aspectRatio: 4 / 5, borderRadius: 16, backgroundColor: '#eee' },
})
