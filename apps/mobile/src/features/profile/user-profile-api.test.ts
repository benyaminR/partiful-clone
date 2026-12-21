import { fetchMutuals, fetchUpcomingPublicEvents, fetchUserProfile, followUser, unfollowUser } from './user-profile-api'

const userId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

const profile = {
  id: userId,
  firstName: 'Ada',
  lastName: 'Lovelace',
  avatarUrl: null,
  birthday: { month: 3, day: 14 },
  joinedAt: '2026-12-21T09:00:00.000Z',
  link: `partiful-clone://u/${userId}`,
  followerCount: 3,
  followingCount: 1,
  viewerFollows: true,
  viewerBlocks: false,
}

const event = {
  id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  status: 'Published',
  title: 'Rooftop drinks',
  startsAt: '2027-01-16T00:00:00.000Z',
  endsAt: null,
  timezone: 'America/New_York',
  locationText: null,
  locationCoordinates: null,
  locationCity: null,
  description: null,
  titleFont: 'Classic',
  theme: 'Midnight',
  effect: 'None',
  host: { id: userId, displayName: 'ada' },
  viewerRole: null,
  cover: null,
  capacity: null,
  waitlistEnabled: false,
  plusOneLimit: 0,
  requiresGuestApproval: false,
  visibility: 'Public',
  guestListDisplay: 'All Guests',
  isAddressHiddenUntilGoing: false,
  isDateTbd: false,
}

/** A fetch that answers `status` with `body`, and records each request's URL and method. */
function respondWith(status: number, body?: unknown) {
  const requests: { url: string, method: string }[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    requests.push({ url, method: init.method ?? 'GET' })
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, requests }
}

const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

describe('fetchUserProfile', () => {
  it('gives the User\'s profile with its Followers', async () => {
    const api = respondWith(200, profile)

    await expect(fetchUserProfile('http://api', userId, api.fetcher)).resolves.toEqual({ isOk: true, profile })
    expect(api.requests).toEqual([{ url: `http://api/users/${userId}`, method: 'GET' }])
  })

  it('gives the API\'s message for a User that does not exist', async () => {
    const api = respondWith(404, { error: 'user_not_found', message: 'This User does not exist' })

    await expect(fetchUserProfile('http://api', userId, api.fetcher)).resolves.toEqual({ isOk: false, message: 'This User does not exist' })
  })

  it('says the server is unreachable when the request fails', async () => {
    await expect(fetchUserProfile('http://api', userId, failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('followUser', () => {
  it('Follows the User and gives their profile back', async () => {
    const api = respondWith(200, profile)

    await expect(followUser('http://api', userId, api.fetcher)).resolves.toEqual({ isOk: true, profile })
    expect(api.requests).toEqual([{ url: `http://api/users/${userId}/follow`, method: 'PUT' }])
  })

  it('gives the API\'s message when it refuses the Follow', async () => {
    const api = respondWith(400, { error: 'cannot_follow_yourself', message: 'You can\'t Follow yourself' })

    await expect(followUser('http://api', userId, api.fetcher)).resolves.toEqual({ isOk: false, message: 'You can\'t Follow yourself' })
  })
})

describe('unfollowUser', () => {
  it('unfollows the User and gives their profile back', async () => {
    const unfollowed = { ...profile, followerCount: 2, viewerFollows: false }
    const api = respondWith(200, unfollowed)

    await expect(unfollowUser('http://api', userId, api.fetcher)).resolves.toEqual({ isOk: true, profile: unfollowed })
    expect(api.requests).toEqual([{ url: `http://api/users/${userId}/follow`, method: 'DELETE' }])
  })
})

describe('fetchUpcomingPublicEvents', () => {
  it('gives the upcoming Public Events the User hosts', async () => {
    const api = respondWith(200, { events: [event] })

    await expect(fetchUpcomingPublicEvents('http://api', userId, api.fetcher)).resolves.toEqual({ isOk: true, events: [event] })
    expect(api.requests).toEqual([{ url: `http://api/users/${userId}/events`, method: 'GET' }])
  })
})

describe('fetchMutuals', () => {
  it('gives the signed-in User\'s Mutuals', async () => {
    const mutuals = [{ id: userId, displayName: 'ada' }]
    const api = respondWith(200, { mutuals })

    await expect(fetchMutuals('http://api', api.fetcher)).resolves.toEqual({ isOk: true, mutuals })
    expect(api.requests).toEqual([{ url: 'http://api/me/mutuals', method: 'GET' }])
  })

  it('says something went wrong when the answer is not Mutuals', async () => {
    const api = respondWith(200, { mutuals: 'none' })

    await expect(fetchMutuals('http://api', api.fetcher)).resolves.toEqual({ isOk: false, message: 'Something went wrong. Try again.' })
  })
})
