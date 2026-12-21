import type { Gif } from '@partiful-clone/shared'

/** Finds GIFs for the GIF picker. */
export interface GifSearch {
  /** The GIFs matching `query`, best match first, or the trending ones when `query` is empty. Throws `GifSearchUnavailable` when the search fails. */
  search(query: string): Promise<Gif[]>
}

export class GifSearchUnavailable extends Error {}

/** How many GIFs one search answers. */
const GIF_LIMIT = 24

const GIPHY_API_URL = 'https://api.giphy.com/v1/gifs'

/** GIFs from the Giphy API, searched with `apiKey`. */
export function createGiphyGifSearch(apiKey: string, { fetcher = fetch }: { fetcher?: typeof fetch } = {}): GifSearch {
  return {
    async search(query) {
      const url = new URL(`${GIPHY_API_URL}/${query === '' ? 'trending' : 'search'}`)
      url.search = new URLSearchParams({ api_key: apiKey, limit: String(GIF_LIMIT), rating: 'pg-13', ...(query === '' ? {} : { q: query }) }).toString()
      let answer: GiphyAnswer
      try {
        const response = await fetcher(url, { headers: { accept: 'application/json' } })
        if (!response.ok) throw new GifSearchUnavailable(`Giphy answered ${response.status}`)
        answer = await response.json() as GiphyAnswer
      } catch (error) {
        throw error instanceof GifSearchUnavailable ? error : new GifSearchUnavailable('Giphy is unreachable', { cause: error })
      }
      return answer.data.map(({ id, images }) => ({
        id,
        url: images.original.url,
        previewUrl: images.fixed_width.url,
        width: Number(images.fixed_width.width),
        height: Number(images.fixed_width.height),
      }))
    },
  }
}

/** The fields of a Giphy search or trending answer the app uses. Sizes arrive as strings. */
interface GiphyAnswer {
  data: {
    id: string
    images: {
      original: { url: string }
      fixed_width: { url: string, width: string, height: string }
    }
  }[]
}
