import type { PhotoAlbum } from '@partiful-clone/shared'

/**
 * What the native share sheet sends for Share album link: the Album Link, which any signed-in User can open.
 * The link goes only in `message`: Android ignores `url`, and iOS would show the link twice if both carried it.
 */
export function albumShare({ eventTitle, link }: Pick<PhotoAlbum, 'eventTitle' | 'link'>): { title: string, message: string } {
  return { title: eventTitle, message: `See the photos from ${eventTitle}: ${link}` }
}

/** The Photo Album's photo count, as its header shows it. */
export const photoCountLabel = (count: number): string =>
  count === 0 ? 'No photos yet' : `${count} ${count === 1 ? 'photo' : 'photos'}`

/**
 * Which photo the full-screen viewer shows after the one at `deletedIndex` was deleted, leaving `remainingCount`:
 * the one that took its place, or the one before if it was the last; `undefined` closes the viewer.
 */
export function viewerIndexAfterDeleting(deletedIndex: number, remainingCount: number): number | undefined {
  if (remainingCount === 0) return undefined
  return Math.min(deletedIndex, remainingCount - 1)
}
