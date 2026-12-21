import {
  addCommunityMember, createCommunity, fetchAddableMutuals, fetchCommunityEvents, fetchCommunityPhotos, fetchCommunityMembers, fetchCommunityPage, fetchMyCommunities,
  joinCommunity, removeCommunityMember, setCommunityRole, uploadCommunityAvatar,
} from './community-api'

const communityId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'
const userId = '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

const page = {
  id: communityId,
  name: 'Brooklyn Runners',
  avatarUrl: null,
  welcomeDescription: 'Welcome, runners!',
  visibility: 'Public',
  location: 'Brooklyn',
  memberCount: 1,
  viewerRole: 'Owner',
  link: `partiful-clone://c/${communityId}`,
  inviteLink: `partiful-clone://c/${communityId}?invite=abc`,
}

const members = { members: [{ id: userId, displayName: 'ada', role: 'Owner' }] }

/** A fetch that answers `status` with `body`, and records each request's URL, method, Content-Type and body. */
function respondWith(status: number, body?: unknown) {
  const requests: { url: string, method: string, contentType: string | null, body?: unknown }[] = []
  const fetcher = (async (url: string, init: RequestInit = {}) => {
    requests.push({
      url, method: init.method ?? 'GET', contentType: new Headers(init.headers).get('content-type'),
      ...(typeof init.body === 'string' ? { body: JSON.parse(init.body) } : {}),
    })
    return new Response(body === undefined ? null : JSON.stringify(body), { status })
  }) as typeof fetch
  return { fetcher, requests }
}

const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch

describe('createCommunity', () => {
  it('posts the new Community and gives it as its Owner sees it', async () => {
    const api = respondWith(201, page)
    const request = { name: 'Brooklyn Runners', welcomeDescription: 'Welcome, runners!', visibility: 'Public' as const, location: 'Brooklyn' }

    await expect(createCommunity('http://api', request, api.fetcher)).resolves.toEqual({ isOk: true, community: page })
    expect(api.requests).toEqual([{ url: 'http://api/communities', method: 'POST', contentType: 'application/json', body: request }])
  })

  it('gives the API\'s message for a Community it refuses', async () => {
    const api = respondWith(400, { error: 'invalid_request', message: 'Give your Community a name' })

    await expect(createCommunity('http://api', { name: '' }, api.fetcher)).resolves.toEqual({ isOk: false, message: 'Give your Community a name' })
  })

  it('says the server is unreachable when the request fails', async () => {
    await expect(createCommunity('http://api', { name: 'Book club' }, failing)).resolves.toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('fetchCommunityPage', () => {
  it('gives the Community as the signed-in User sees it', async () => {
    const api = respondWith(200, page)

    await expect(fetchCommunityPage('http://api', communityId, undefined, api.fetcher)).resolves.toEqual({ isOk: true, community: page })
    expect(api.requests[0]).toMatchObject({ url: `http://api/communities/${communityId}`, method: 'GET' })
  })

  it('passes on the invite token of a Community Invite Link', async () => {
    const api = respondWith(200, page)

    await fetchCommunityPage('http://api', communityId, 'abc 123', api.fetcher)

    expect(api.requests[0]?.url).toBe(`http://api/communities/${communityId}?invite=abc%20123`)
  })

  it('gives the API\'s message for a Community the User may not see', async () => {
    const api = respondWith(404, { error: 'community_not_found', message: 'This Community does not exist' })

    await expect(fetchCommunityPage('http://api', communityId, undefined, api.fetcher)).resolves.toEqual({ isOk: false, message: 'This Community does not exist' })
  })
})

describe('uploadCommunityAvatar', () => {
  const readFile = (async () => new Response(new Blob(['image-bytes']))) as unknown as typeof fetch

  it('puts the picked photo\'s bytes typed by its media type', async () => {
    const api = respondWith(200, page)

    const result = await uploadCommunityAvatar('http://api', communityId, { uri: 'file:///runners.png', mimeType: 'image/png' }, api.fetcher, readFile)

    expect(result).toEqual({ isOk: true, community: page })
    expect(api.requests).toEqual([{ url: `http://api/communities/${communityId}/avatar`, method: 'PUT', contentType: 'image/png' }])
  })

  it('types a photo without a media type as JPEG', async () => {
    const api = respondWith(200, page)

    await uploadCommunityAvatar('http://api', communityId, { uri: 'file:///runners' }, api.fetcher, readFile)

    expect(api.requests[0]?.contentType).toBe('image/jpeg')
  })
})

describe('joinCommunity', () => {
  it('joins with the invite token of a Community Invite Link', async () => {
    const api = respondWith(200, { ...page, viewerRole: 'Member' })

    await expect(joinCommunity('http://api', communityId, 'abc', api.fetcher)).resolves.toEqual({ isOk: true, community: { ...page, viewerRole: 'Member' } })
    expect(api.requests).toEqual([{ url: `http://api/communities/${communityId}/join`, method: 'POST', contentType: 'application/json', body: { inviteToken: 'abc' } }])
  })

  it('joins a Public Community without a token', async () => {
    const api = respondWith(200, page)

    await joinCommunity('http://api', communityId, undefined, api.fetcher)

    expect(api.requests[0]?.body).toEqual({})
  })
})

describe('fetchCommunityMembers', () => {
  it('gives the Community Members with their roles', async () => {
    const api = respondWith(200, members)

    await expect(fetchCommunityMembers('http://api', communityId, api.fetcher)).resolves.toEqual({ isOk: true, members: members.members })
    expect(api.requests[0]).toMatchObject({ url: `http://api/communities/${communityId}/members`, method: 'GET' })
  })
})

describe('setCommunityRole', () => {
  it('puts the Community Member\'s new role and gives the Community Members', async () => {
    const api = respondWith(200, members)

    await expect(setCommunityRole('http://api', communityId, userId, 'Admin', api.fetcher)).resolves.toEqual({ isOk: true, members: members.members })
    expect(api.requests).toEqual([{ url: `http://api/communities/${communityId}/members/${userId}`, method: 'PUT', contentType: 'application/json', body: { role: 'Admin' } }])
  })

  it('gives the API\'s message when the viewer may not manage Community Members', async () => {
    const api = respondWith(403, { error: 'not_a_community_admin', message: 'Only the Owner and Admins can manage Community Members' })

    await expect(setCommunityRole('http://api', communityId, userId, 'Admin', api.fetcher))
      .resolves.toEqual({ isOk: false, message: 'Only the Owner and Admins can manage Community Members' })
  })
})

describe('removeCommunityMember', () => {
  it('deletes the Community Member and gives the rest', async () => {
    const api = respondWith(200, members)

    await expect(removeCommunityMember('http://api', communityId, userId, api.fetcher)).resolves.toEqual({ isOk: true, members: members.members })
    expect(api.requests[0]).toMatchObject({ url: `http://api/communities/${communityId}/members/${userId}`, method: 'DELETE' })
  })
})

describe('addCommunityMember', () => {
  it('posts the User to add', async () => {
    const api = respondWith(200, members)

    await expect(addCommunityMember('http://api', communityId, userId, api.fetcher)).resolves.toEqual({ isOk: true, members: members.members })
    expect(api.requests).toEqual([{ url: `http://api/communities/${communityId}/members`, method: 'POST', contentType: 'application/json', body: { userId } }])
  })
})

describe('fetchAddableMutuals', () => {
  it('gives the Mutuals the viewer can add', async () => {
    const mutuals = [{ id: userId, displayName: 'ada' }]
    const api = respondWith(200, { mutuals })

    await expect(fetchAddableMutuals('http://api', communityId, api.fetcher)).resolves.toEqual({ isOk: true, mutuals })
    expect(api.requests[0]).toMatchObject({ url: `http://api/communities/${communityId}/mutuals`, method: 'GET' })
  })
})

describe('fetchMyCommunities', () => {
  it('gives the Communities the User owns and joined', async () => {
    const summary = { id: communityId, name: 'Brooklyn Runners', avatarUrl: null, memberCount: 1, role: 'Owner' }
    const api = respondWith(200, { owned: [summary], joined: [] })

    await expect(fetchMyCommunities('http://api', api.fetcher)).resolves.toEqual({ isOk: true, communities: { owned: [summary], joined: [] } })
    expect(api.requests[0]).toMatchObject({ url: 'http://api/me/communities', method: 'GET' })
  })

  it('says something went wrong when the answer is not the expected shape', async () => {
    const api = respondWith(200, { owned: 'nope' })

    await expect(fetchMyCommunities('http://api', api.fetcher)).resolves.toEqual({ isOk: false, message: 'Something went wrong. Try again.' })
  })
})

describe('fetchCommunityEvents', () => {
  it('gives the Events tab: the upcoming and Past Linked Events the signed-in User may see', async () => {
    const api = respondWith(200, { upcoming: [], past: [] })

    await expect(fetchCommunityEvents('http://api', communityId, api.fetcher)).resolves.toEqual({ isOk: true, events: { upcoming: [], past: [] } })
    expect(api.requests).toEqual([{ url: `http://api/communities/${communityId}/events`, method: 'GET', contentType: null }])
  })

  it('gives the API\'s message for a Community the User may not see', async () => {
    const api = respondWith(404, { error: 'community_not_found', message: 'This Community does not exist' })

    await expect(fetchCommunityEvents('http://api', communityId, api.fetcher)).resolves.toEqual({ isOk: false, message: 'This Community does not exist' })
  })
})

describe('fetchCommunityPhotos', () => {
  it('gives the Photos tab: the photos of the Linked Events\' Photo Albums', async () => {
    const photo = {
      id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
      url: '/photos/9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
      uploader: { id: userId, displayName: 'ada' },
      uploadedAt: '2026-12-21T10:00:00.000Z',
      eventId: '5f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
      eventTitle: 'Sunday long run',
    }
    const api = respondWith(200, { photos: [photo] })

    await expect(fetchCommunityPhotos('http://api', communityId, api.fetcher)).resolves.toEqual({ isOk: true, photos: [photo] })
    expect(api.requests).toEqual([{ url: `http://api/communities/${communityId}/photos`, method: 'GET', contentType: null }])
  })
})
