import { fetchNotificationInbox, markAllNotificationsRead, markNotificationRead } from './notification-api'

const cancellation = {
  id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  kind: 'Event cancellation',
  eventId: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  communityId: null,
  text: 'Rooftop drinks was cancelled',
  createdAt: '2027-01-16T00:00:00.000Z',
  readAt: null,
}

const unreadInbox = { notifications: [cancellation], unreadCount: 1 }
const readInbox = { notifications: [{ ...cancellation, readAt: '2027-01-17T00:00:00.000Z' }], unreadCount: 0 }

/** A fetch that answers `status` with `body`, and records each request. */
function respondWith(status: number, body?: unknown) {
  const requests: { url: string, method: string }[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    requests.push({ url, method: init.method ?? 'GET' })
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, requests }
}

const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

describe('fetchNotificationInbox', () => {
  it('gets the signed-in User\'s Notifications and unread count', async () => {
    const api = respondWith(200, unreadInbox)

    await expect(fetchNotificationInbox('http://api', api.fetcher)).resolves.toEqual({ isOk: true, inbox: unreadInbox })
    expect(api.requests).toEqual([{ url: 'http://api/notifications', method: 'GET' }])
  })

  it('says something went wrong when the answer is not an inbox', async () => {
    await expect(fetchNotificationInbox('http://api', respondWith(200, { notifications: 'none' }).fetcher))
      .resolves.toEqual({ isOk: false, message: 'Something went wrong. Try again.' })
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(fetchNotificationInbox('http://api', failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('markNotificationRead', () => {
  it('posts to the Notification\'s read route and gives the updated inbox', async () => {
    const api = respondWith(200, readInbox)

    await expect(markNotificationRead('http://api', cancellation.id, api.fetcher)).resolves.toEqual({ isOk: true, inbox: readInbox })
    expect(api.requests).toEqual([{ url: `http://api/notifications/${cancellation.id}/read`, method: 'POST' }])
  })

  it('gives the API\'s message when the Notification does not exist', async () => {
    const api = respondWith(404, { error: 'notification_not_found', message: 'This Notification does not exist' })

    await expect(markNotificationRead('http://api', cancellation.id, api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'This Notification does not exist' })
  })
})

describe('markAllNotificationsRead', () => {
  it('posts to the inbox\'s read route and gives the updated inbox', async () => {
    const api = respondWith(200, readInbox)

    await expect(markAllNotificationsRead('http://api', api.fetcher)).resolves.toEqual({ isOk: true, inbox: readInbox })
    expect(api.requests).toEqual([{ url: 'http://api/notifications/read', method: 'POST' }])
  })
})
