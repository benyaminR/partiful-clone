import type { OwnProfile } from '@partiful-clone/shared'
import type { SignedInFetch } from '@/features/auth/signed-in-fetch'
import { readOwnProfile, updateProfile, uploadProfilePhoto } from './profile-api'

const profile: OwnProfile = {
  id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', email: 'ada@example.com', firstName: 'Ada', lastName: 'Lovelace',
  avatarUrl: null, birthday: '1990-03-14', phone: '+12125550100', joinedAt: '2026-12-21T09:00:00.000Z',
}

interface SentRequest { path: string, method?: string, contentType: string | null, body: unknown }

function fakeApi(status: number, answer: unknown) {
  const sent: SentRequest[] = []
  const signedInFetch: SignedInFetch = async (path, init = {}) => {
    sent.push({ path, method: init.method, contentType: new Headers(init.headers).get('content-type'), body: init.body })
    return new Response(JSON.stringify(answer), { status })
  }
  return { sent, signedInFetch }
}

const failing: SignedInFetch = async () => { throw new TypeError('Network request failed') }

describe('readOwnProfile', () => {
  it('gives the signed-in User\'s profile', async () => {
    const { sent, signedInFetch } = fakeApi(200, profile)

    await expect(readOwnProfile(signedInFetch)).resolves.toEqual({ isSaved: true, profile })
    expect(sent).toMatchObject([{ path: '/me/profile' }])
  })

  it('says the server is unreachable on a network error', async () => {
    await expect(readOwnProfile(failing)).resolves.toEqual({ isSaved: false, message: 'Can\'t reach the server. Try again.' })
  })
})

describe('updateProfile', () => {
  it('sends the changed fields and gives the saved profile', async () => {
    const { sent, signedInFetch } = fakeApi(200, profile)

    await expect(updateProfile(signedInFetch, { firstName: 'Ada', lastName: 'Lovelace' })).resolves.toEqual({ isSaved: true, profile })
    expect(sent).toEqual([{ path: '/me/profile', method: 'PATCH', contentType: 'application/json', body: '{"firstName":"Ada","lastName":"Lovelace"}' }])
  })

  it('gives the API\'s message when it refuses the profile', async () => {
    const { signedInFetch } = fakeApi(400, { error: 'invalid_request', message: 'Enter your first name' })

    await expect(updateProfile(signedInFetch, { firstName: '' })).resolves.toEqual({ isSaved: false, message: 'Enter your first name' })
  })
})

describe('uploadProfilePhoto', () => {
  it('sends the picked photo\'s bytes typed by its media type', async () => {
    const { sent, signedInFetch } = fakeApi(200, { ...profile, avatarUrl: '/avatars/a' })
    const photo = new Blob(['photo-bytes'])
    const readFile = (async () => new Response(photo)) as unknown as typeof fetch

    const result = await uploadProfilePhoto(signedInFetch, { uri: 'file:///photo.png', mimeType: 'image/png' }, readFile)

    expect(result).toEqual({ isSaved: true, profile: { ...profile, avatarUrl: '/avatars/a' } })
    expect(sent).toMatchObject([{ path: '/me/profile/photo', method: 'PUT', contentType: 'image/png' }])
  })

  it('types a photo without a media type as JPEG', async () => {
    const { sent, signedInFetch } = fakeApi(200, profile)
    const readFile = (async () => new Response(new Blob(['photo-bytes']))) as unknown as typeof fetch

    await uploadProfilePhoto(signedInFetch, { uri: 'file:///photo.jpg' }, readFile)

    expect(sent).toMatchObject([{ contentType: 'image/jpeg' }])
  })
})
