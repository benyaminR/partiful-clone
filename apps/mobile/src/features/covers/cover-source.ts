import type { Cover } from '@partiful-clone/shared'
import type { ImageSourcePropType } from 'react-native'
import type { PickedCover } from './picked-cover'
import { POSTER_IMAGES } from './poster-images'

/** Where to load the image of an Event's Cover, or of one a Host just chose, from; `undefined` when there is none. */
export function coverSource(cover: Cover | PickedCover | null, apiUrl: string): ImageSourcePropType | undefined {
  if (cover === null) return undefined
  if (cover.kind === 'Poster') return POSTER_IMAGES[cover.posterId]
  if (cover.kind === 'Gif') return { uri: cover.url }
  return 'url' in cover ? { uri: `${apiUrl}${cover.url}` } : { uri: cover.image.uri }
}
