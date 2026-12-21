import { fetchActivityFeed, fetchMentionableUsers, postComment, uploadCommentPhoto } from './activity-feed-api'

const eventId = '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'
const comment = {
  id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  eventId,
  parentId: null,
  author: { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
  text: 'Doors at 7',
  gif: null,
  photo: null,
  mentions: [],
  createdAt: '2027-01-16T00:00:00.000Z',
}
const feed = { comments: [{ ...comment, replies: [] }], viewerCanComment: true, photoPosts: [], eventChangePosts: [] }

/** A fetch that answers `status` with `body`, and records each request. */
function respondWith(status: number, body?: unknown) {
  const requests: { url: string, method: string, body?: unknown }[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    requests.push({ url, method: init.method ?? 'GET', ...(typeof init.body === 'string' ? { body: JSON.parse(init.body) } : {}) })
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, requests }
}

const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

describe('fetchActivityFeed', () => {
  it('gets the Event\'s Comments and whether the viewer may comment', async () => {
    const api = respondWith(200, feed)

    await expect(fetchActivityFeed('http://api', eventId, api.fetcher)).resolves.toEqual({ isOk: true, feed })
    expect(api.requests).toEqual([{ url: `http://api/events/${eventId}/activity-feed`, method: 'GET' }])
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(fetchActivityFeed('http://api', eventId, failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('postComment', () => {
  it('posts a reply and gives the posted Comment', async () => {
    const reply = { ...comment, id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', parentId: comment.id, text: 'Perfect' }
    const api = respondWith(201, reply)

    await expect(postComment('http://api', eventId, { text: 'Perfect', parentId: comment.id }, api.fetcher)).resolves.toEqual({ isOk: true, comment: reply })
    expect(api.requests).toEqual([{ url: `http://api/events/${eventId}/comments`, method: 'POST', body: { text: 'Perfect', parentId: comment.id } }])
  })

  it('shows the API\'s message when it refuses the Comment', async () => {
    const api = respondWith(403, { error: 'cannot_comment', message: 'Only Hosts and Going or Maybe Guests can comment' })

    await expect(postComment('http://api', eventId, { text: 'Hi' }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Only Hosts and Going or Maybe Guests can comment' })
  })

  it('says something went wrong when the answer is not a Comment', async () => {
    await expect(postComment('http://api', eventId, { text: 'Hi' }, respondWith(201, { id: 'nope' }).fetcher))
      .resolves.toEqual({ isOk: false, message: 'Something went wrong. Try again.' })
  })
})

describe('fetchMentionableUsers', () => {
  it('gets whom the viewer may @mention', async () => {
    const offered = { users: [{ id: comment.author.id, displayName: 'ada' }] }
    const api = respondWith(200, offered)

    await expect(fetchMentionableUsers('http://api', eventId, api.fetcher)).resolves.toEqual({ isOk: true, users: offered.users })
    expect(api.requests).toEqual([{ url: `http://api/events/${eventId}/mentionable-users`, method: 'GET' }])
  })
})

describe('uploadCommentPhoto', () => {
  const photo = { id: '0b1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', url: '/comment-photos/0b1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10' }
  const readFile = (async () => new Response(new Blob(['image-bytes']))) as unknown as typeof fetch

  it('uploads the picked photo\'s bytes, typed by its media type, and gives the Comment Photo', async () => {
    const requests: { url: string, method?: string, contentType: string | null }[] = []
    const fetcher = (async (url: string, init: RequestInit = {}) => {
      requests.push({ url, method: init.method, contentType: new Headers(init.headers).get('content-type') })
      return new Response(JSON.stringify(photo), { status: 201 })
    }) as typeof fetch

    await expect(uploadCommentPhoto('http://api', eventId, { uri: 'file:///photo.png', mimeType: 'image/png' }, fetcher, readFile))
      .resolves.toEqual({ isOk: true, photo })
    expect(requests).toEqual([{ url: `http://api/events/${eventId}/comment-photos`, method: 'POST', contentType: 'image/png' }])
  })

  it('shows the API\'s message when it refuses the photo', async () => {
    const api = respondWith(415, { error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' })

    await expect(uploadCommentPhoto('http://api', eventId, { uri: 'file:///photo.gif', mimeType: 'image/gif' }, api.fetcher, readFile))
      .resolves.toEqual({ isOk: false, message: 'Choose a JPEG, PNG, HEIC or WebP image' })
  })
})
