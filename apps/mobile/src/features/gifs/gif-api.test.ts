import { fetchGifPicker, searchGifs } from './gif-api'

const gif = {
  id: 'l0MYt5jPR6QX5pnqM',
  url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif',
  previewUrl: 'https://media2.giphy.com/media/l0MYt5jPR6QX5pnqM/200w.gif',
  width: 200,
  height: 113,
}

/** A fetch that answers `status` with `body`, and records each request's URL. */
function respondWith(status: number, body: unknown) {
  const urls: string[] = []
  const fetcher = (async (url: string) => {
    urls.push(url)
    return new Response(JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, urls }
}

describe('fetchGifPicker', () => {
  it('says whether the GIF picker is shown', async () => {
    const api = respondWith(200, { isAvailable: true })

    await expect(fetchGifPicker('http://api', api.fetcher)).resolves.toBe(true)
    expect(api.urls).toEqual(['http://api/gifs/picker'])
  })

  it('hides the GIF picker when the API can\'t say', async () => {
    await expect(fetchGifPicker('http://api', respondWith(500, {}).fetcher)).resolves.toBe(false)
    await expect(fetchGifPicker('http://api', (async () => { throw new TypeError('Network request failed') }) as typeof fetch)).resolves.toBe(false)
  })
})

describe('searchGifs', () => {
  it('gets the GIFs matching the search', async () => {
    const api = respondWith(200, { gifs: [gif] })

    await expect(searchGifs('http://api', 'party time', api.fetcher)).resolves.toEqual({ isOk: true, gifs: [gif] })
    expect(api.urls).toEqual(['http://api/gifs?query=party+time'])
  })

  it('shows the API\'s message when the search fails', async () => {
    const api = respondWith(502, { error: 'gif_search_unavailable', message: 'GIFs are unavailable right now. Try again.' })

    await expect(searchGifs('http://api', '', api.fetcher)).resolves.toEqual({ isOk: false, message: 'GIFs are unavailable right now. Try again.' })
  })
})
