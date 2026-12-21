import { blockUser, fetchBlockList, fetchOptOutList, optOutOfHost, removeOptOut, unblockUser } from './safety-api'

const userId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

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

describe('fetchBlockList', () => {
  it('gives the Users the viewer Blocks', async () => {
    const api = respondWith(200, { blockedUsers: [{ id: userId, displayName: 'ada' }] })

    const result = await fetchBlockList('http://api.test', api.fetcher)

    expect(result).toEqual({ isOk: true, blockedUsers: [{ id: userId, displayName: 'ada' }] })
    expect(api.requests).toEqual([{ url: 'http://api.test/me/blocks', method: 'GET' }])
  })

  it('says the server can\'t be reached when the request fails', async () => {
    expect(await fetchBlockList('http://api.test', failing)).toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })

  it('says something went wrong when the answer is not a Block List', async () => {
    const api = respondWith(200, { blockedUsers: [{ displayName: 'ada' }] })

    expect(await fetchBlockList('http://api.test', api.fetcher)).toEqual({ isOk: false, message: 'Something went wrong. Try again.' })
  })
})

describe('blockUser', () => {
  it('Blocks the User', async () => {
    const api = respondWith(204)

    expect(await blockUser('http://api.test', userId, api.fetcher)).toEqual({ isOk: true })
    expect(api.requests).toEqual([{ url: `http://api.test/users/${userId}/block`, method: 'PUT' }])
  })

  it('shows the API\'s message when it refuses', async () => {
    const api = respondWith(400, { error: 'cannot_block_yourself', message: 'You can\'t Block yourself' })

    expect(await blockUser('http://api.test', userId, api.fetcher)).toEqual({ isOk: false, message: 'You can\'t Block yourself' })
  })
})

describe('unblockUser', () => {
  it('unblocks the User', async () => {
    const api = respondWith(204)

    expect(await unblockUser('http://api.test', userId, api.fetcher)).toEqual({ isOk: true })
    expect(api.requests).toEqual([{ url: `http://api.test/users/${userId}/block`, method: 'DELETE' }])
  })
})

describe('fetchOptOutList', () => {
  it('gives the Hosts the viewer opted out of', async () => {
    const api = respondWith(200, { hosts: [{ id: userId, displayName: 'grace' }] })

    const result = await fetchOptOutList('http://api.test', api.fetcher)

    expect(result).toEqual({ isOk: true, hosts: [{ id: userId, displayName: 'grace' }] })
    expect(api.requests).toEqual([{ url: 'http://api.test/me/opt-outs', method: 'GET' }])
  })
})

describe('optOutOfHost', () => {
  it('opts out of the Host\'s invites', async () => {
    const api = respondWith(204)

    expect(await optOutOfHost('http://api.test', userId, api.fetcher)).toEqual({ isOk: true })
    expect(api.requests).toEqual([{ url: `http://api.test/users/${userId}/opt-out`, method: 'PUT' }])
  })

  it('says the server can\'t be reached when the request fails', async () => {
    expect(await optOutOfHost('http://api.test', userId, failing)).toEqual({ isOk: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('removeOptOut', () => {
  it('takes the Host off the Opt-Out List', async () => {
    const api = respondWith(204)

    expect(await removeOptOut('http://api.test', userId, api.fetcher)).toEqual({ isOk: true })
    expect(api.requests).toEqual([{ url: `http://api.test/users/${userId}/opt-out`, method: 'DELETE' }])
  })
})
