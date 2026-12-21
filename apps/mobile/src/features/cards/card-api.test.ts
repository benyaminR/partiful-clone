import { createCard, fetchCard, fetchYourCards, saveCardCover } from './card-api'

const cardId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

const card = {
  id: cardId,
  title: 'Happy birthday!',
  message: 'Have a great one',
  theme: 'Sunset',
  effect: 'Confetti',
  cover: null,
  link: `partiful-clone://card/${cardId}`,
  author: { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
  createdAt: '2027-01-16T03:00:00.000Z',
}

/** A fetch that answers `status` with `body`, and records each request's URL, method, Content-Type and JSON body. */
function respondWith(status: number, body?: unknown) {
  const requests: { url: string, method: string, contentType: string | null, body?: unknown }[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    const sent = typeof init.body === 'string' ? { body: JSON.parse(init.body) as unknown } : {}
    requests.push({ url, method: init.method ?? 'GET', contentType: new Headers(init.headers).get('content-type'), ...sent })
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, requests }
}

const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

describe('createCard', () => {
  it('creates the Card and gives it back', async () => {
    const api = respondWith(201, card)
    const request = { title: 'Happy birthday!', message: 'Have a great one', theme: 'Sunset', effect: 'Confetti' } as const

    await expect(createCard('http://api', request, api.fetcher)).resolves.toEqual({ isOk: true, card })
    expect(api.requests).toEqual([{ url: 'http://api/cards', method: 'POST', contentType: 'application/json', body: request }])
  })

  it('gives the API\'s message when it refuses the Card', async () => {
    const api = respondWith(400, { error: 'invalid_request', message: 'Give your Card a title' })

    await expect(createCard('http://api', { title: '', message: '' }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Give your Card a title' })
  })

  it('says the server is unreachable when the request fails', async () => {
    await expect(createCard('http://api', { title: 'Hi', message: '' }, failing))
      .resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('fetchCard', () => {
  it('gives the Card a Card Link opens', async () => {
    const api = respondWith(200, card)

    await expect(fetchCard('http://api', cardId, api.fetcher)).resolves.toEqual({ isOk: true, card })
    expect(api.requests).toEqual([{ url: `http://api/cards/${cardId}`, method: 'GET', contentType: null }])
  })

  it('gives the API\'s message for a Card that does not exist', async () => {
    const api = respondWith(404, { error: 'card_not_found', message: 'This Card does not exist' })

    await expect(fetchCard('http://api', cardId, api.fetcher)).resolves.toEqual({ isOk: false, message: 'This Card does not exist' })
  })
})

describe('fetchYourCards', () => {
  it('gives Your Cards', async () => {
    const api = respondWith(200, { cards: [card] })

    await expect(fetchYourCards('http://api', api.fetcher)).resolves.toEqual({ isOk: true, cards: [card] })
    expect(api.requests).toEqual([{ url: 'http://api/me/cards', method: 'GET', contentType: null }])
  })

  it('says something went wrong when the answer is not Your Cards', async () => {
    const api = respondWith(200, { cards: [{ id: 'nope' }] })

    await expect(fetchYourCards('http://api', api.fetcher)).resolves.toEqual({ isOk: false, message: 'Something went wrong. Try again.' })
  })
})

describe('saveCardCover', () => {
  const covered = { ...card, cover: { kind: 'Poster', posterId: 'birthday-balloons' } }

  it('makes a picked Poster the Card\'s Cover', async () => {
    const api = respondWith(200, covered)

    await expect(saveCardCover('http://api', cardId, { kind: 'Poster', posterId: 'birthday-balloons' }, api.fetcher))
      .resolves.toEqual({ isOk: true, card: covered })
    expect(api.requests).toEqual([{
      url: `http://api/cards/${cardId}/cover`, method: 'PUT', contentType: 'application/json', body: { posterId: 'birthday-balloons' },
    }])
  })

  it('makes a picked GIF the Card\'s Cover', async () => {
    const api = respondWith(200, covered)

    await saveCardCover('http://api', cardId, { kind: 'Gif', gifId: 'l0MYt5jPR6QX5pnqM', url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' }, api.fetcher)

    expect(api.requests).toEqual([{
      url: `http://api/cards/${cardId}/cover/gif`, method: 'PUT', contentType: 'application/json', body: { gifId: 'l0MYt5jPR6QX5pnqM' },
    }])
  })

  it('uploads a picked image as the Card\'s Cover', async () => {
    const api = respondWith(200, covered)
    const readFile = (async () => new Response(new Blob(['png-bytes']))) as unknown as typeof fetch

    await saveCardCover('http://api', cardId, { kind: 'Upload', image: { uri: 'file:///cover.png', mimeType: 'image/png' } }, api.fetcher, readFile)

    expect(api.requests).toEqual([{ url: `http://api/cards/${cardId}/cover/upload`, method: 'PUT', contentType: 'image/png' }])
  })
})
