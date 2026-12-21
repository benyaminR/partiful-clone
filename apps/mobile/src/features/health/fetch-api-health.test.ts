import { describeApiHealth, fetchApiHealth } from './fetch-api-health'

const respondWith = (status: number, body: unknown): typeof fetch =>
  (async () => new Response(JSON.stringify(body), { status })) as typeof fetch

describe('fetchApiHealth', () => {
  it('reports the database state when the API answers', async () => {
    await expect(fetchApiHealth('http://api', respondWith(200, { status: 'ok', database: 'ok' })))
      .resolves.toEqual({ isReachable: true, database: 'ok' })
  })

  it('treats an error status as unreachable', async () => {
    await expect(fetchApiHealth('http://api', respondWith(500, {}))).resolves.toEqual({ isReachable: false })
  })

  it('treats a body that breaks the contract as unreachable', async () => {
    await expect(fetchApiHealth('http://api', respondWith(200, { status: 'fine' }))).resolves.toEqual({ isReachable: false })
  })

  it('treats a network error as unreachable', async () => {
    const failing = (async () => { throw new TypeError('Network request failed') }) as typeof fetch
    await expect(fetchApiHealth('http://api', failing)).resolves.toEqual({ isReachable: false })
  })
})

describe('describeApiHealth', () => {
  it('says the API is connected and the database ok', () => {
    expect(describeApiHealth({ isReachable: true, database: 'ok' })).toBe('API connected · database ok')
  })

  it('says the API is unreachable', () => {
    expect(describeApiHealth({ isReachable: false })).toBe('API unreachable')
  })
})
