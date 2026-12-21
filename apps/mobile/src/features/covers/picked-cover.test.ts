import { savePickedCover } from './picked-cover'

const eventId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

/** A fetch that records each request's URL, method and Content-Type, and answers 404. */
function recordRequests() {
  const requests: { url: string, method?: string, contentType: string | null }[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    requests.push({ url, method: init.method, contentType: new Headers(init.headers).get('content-type') })
    return new Response(JSON.stringify({ error: 'event_not_found', message: 'This Event does not exist' }), { status: 404 })
  }) as typeof fetch
  return { fetcher, requests }
}

describe('savePickedCover', () => {
  it('saves a Poster as the Event\'s Cover', async () => {
    const api = recordRequests()

    await savePickedCover('http://api', eventId, { kind: 'Poster', posterId: 'birthday-balloons' }, api.fetcher)

    expect(api.requests).toEqual([{ url: `http://api/events/${eventId}/cover`, method: 'PUT', contentType: 'application/json' }])
  })

  it('saves a GIF from the GIF picker as the Event\'s Cover', async () => {
    const api = recordRequests()
    const gif = { id: 'l0MYt5jPR6QX5pnqM', url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' }

    await savePickedCover('http://api', eventId, { kind: 'Gif', gifId: gif.id, url: gif.url }, api.fetcher)

    expect(api.requests).toEqual([{ url: `http://api/events/${eventId}/cover/gif`, method: 'PUT', contentType: 'application/json' }])
  })

  it('uploads a picked image as the Event\'s Cover', async () => {
    const api = recordRequests()
    const readFile = (async () => new Response(new Blob(['image-bytes']))) as unknown as typeof fetch

    const result = await savePickedCover('http://api', eventId, { kind: 'Upload', image: { uri: 'file:///cover.png', mimeType: 'image/png' } }, api.fetcher, readFile)

    expect(result).toEqual({ isOk: false, message: 'This Event does not exist' })
    expect(api.requests).toEqual([{ url: `http://api/events/${eventId}/cover/upload`, method: 'PUT', contentType: 'image/png' }])
  })
})
