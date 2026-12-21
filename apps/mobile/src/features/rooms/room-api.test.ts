import { createRoom, fetchCommunityRooms, fetchRoomHistory, postRoomMessage, uploadRoomPhoto } from './room-api'

const communityId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'
const roomId = '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'
const room = { id: roomId, communityId, name: 'General', onlyAdminsPost: false, viewerCanPost: true }
const message = {
  id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  roomId,
  author: { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
  text: 'Morning run at 7?',
  gif: null,
  photo: null,
  mentions: [],
  createdAt: '2027-01-16T00:00:00.000Z',
}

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

describe('fetchCommunityRooms', () => {
  it('gets the Community\'s Rooms', async () => {
    const api = respondWith(200, { rooms: [room] })

    await expect(fetchCommunityRooms('http://api', communityId, api.fetcher)).resolves.toEqual({ isOk: true, rooms: [room] })
    expect(api.requests).toEqual([{ url: `http://api/communities/${communityId}/rooms`, method: 'GET' }])
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(fetchCommunityRooms('http://api', communityId, failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('createRoom', () => {
  it('makes a Room and gives it', async () => {
    const api = respondWith(201, { ...room, name: 'Long runs' })

    await expect(createRoom('http://api', communityId, { name: 'Long runs' }, api.fetcher)).resolves.toEqual({ isOk: true, room: { ...room, name: 'Long runs' } })
    expect(api.requests).toEqual([{ url: `http://api/communities/${communityId}/rooms`, method: 'POST', body: { name: 'Long runs' } }])
  })

  it('shows the API\'s message when it refuses the Room', async () => {
    const api = respondWith(409, { error: 'room_name_taken', message: 'This Community already has a Room of that name' })

    await expect(createRoom('http://api', communityId, { name: 'General' }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'This Community already has a Room of that name' })
  })
})

describe('fetchRoomHistory', () => {
  it('gets the newest page of the Room\'s history', async () => {
    const api = respondWith(200, { messages: [message], olderCursor: null })

    await expect(fetchRoomHistory('http://api', roomId, undefined, api.fetcher)).resolves.toEqual({ isOk: true, history: { messages: [message], olderCursor: null } })
    expect(api.requests).toEqual([{ url: `http://api/rooms/${roomId}/messages`, method: 'GET' }])
  })

  it('gets the page before a cursor', async () => {
    const api = respondWith(200, { messages: [], olderCursor: null })

    await fetchRoomHistory('http://api', roomId, message.id, api.fetcher)

    expect(api.requests).toEqual([{ url: `http://api/rooms/${roomId}/messages?before=${message.id}`, method: 'GET' }])
  })
})

describe('postRoomMessage', () => {
  it('posts a Room Message and gives it', async () => {
    const api = respondWith(201, message)

    await expect(postRoomMessage('http://api', roomId, { text: 'Morning run at 7?' }, api.fetcher)).resolves.toEqual({ isOk: true, message })
    expect(api.requests).toEqual([{ url: `http://api/rooms/${roomId}/messages`, method: 'POST', body: { text: 'Morning run at 7?' } }])
  })

  it('shows the API\'s message when it refuses the Room Message', async () => {
    const api = respondWith(403, { error: 'only_admins_post', message: 'Only the Owner and Admins post in this Room' })

    await expect(postRoomMessage('http://api', roomId, { text: 'Hi' }, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Only the Owner and Admins post in this Room' })
  })

  it('says something went wrong when the answer is not a Room Message', async () => {
    await expect(postRoomMessage('http://api', roomId, { text: 'Hi' }, respondWith(201, { id: 'nope' }).fetcher))
      .resolves.toEqual({ isOk: false, message: 'Something went wrong. Try again.' })
  })
})

describe('uploadRoomPhoto', () => {
  it('uploads the picked photo\'s bytes as a Room Photo', async () => {
    const photo = { id: '5f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', url: '/room-photos/5f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10' }
    const api = respondWith(201, photo)
    const readFile = (async () => new Response('png bytes')) as unknown as typeof fetch

    await expect(uploadRoomPhoto('http://api', roomId, { uri: 'file:///photo.png', mimeType: 'image/png' }, api.fetcher, readFile))
      .resolves.toEqual({ isOk: true, photo })
    expect(api.requests).toEqual([{ url: `http://api/rooms/${roomId}/photos`, method: 'POST' }])
  })
})
