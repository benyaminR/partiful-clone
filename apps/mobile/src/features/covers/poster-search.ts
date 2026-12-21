import { POSTERS, type PosterCategory } from '@partiful-clone/shared'

interface PosterSearch {
  /** The selected category tab. */
  category: PosterCategory
  /** What the Host typed in the search field; a search looks through the whole library, not just the tab. */
  query: string
}

/** The Posters the Cover picker shows: those whose title or category matches the search, or else those of the tab. */
export function findPosters({ category, query }: PosterSearch): typeof POSTERS[number][] {
  const words = query.trim().toLowerCase()
  if (words === '') return POSTERS.filter((poster) => (poster.categories as readonly PosterCategory[]).includes(category))
  return POSTERS.filter((poster) => [poster.title, ...poster.categories].some((text: string) => text.toLowerCase().includes(words)))
}
