import { apiErrorSchema, ownProfileSchema, type OwnProfile, type ProfileUpdateRequest } from '@partiful-clone/shared'
import type { SignedInFetch } from '@/features/auth/signed-in-fetch'

/** What the API made of a profile read or change: the saved profile, or a message to show. */
export type ProfileResult = { isSaved: true, profile: OwnProfile } | { isSaved: false, message: string }

/** A photo picked from the library or taken with the camera. */
export interface PickedPhoto {
  uri: string
  mimeType?: string
}

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

export const readOwnProfile = (signedInFetch: SignedInFetch): Promise<ProfileResult> =>
  requestProfile(() => signedInFetch('/me/profile'))

export const updateProfile = (signedInFetch: SignedInFetch, request: ProfileUpdateRequest): Promise<ProfileResult> =>
  requestProfile(() => signedInFetch('/me/profile', {
    method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(request),
  }))

/** Uploads a photo as the User's avatar. `readFile` reads the picked photo's local file. */
export const uploadProfilePhoto = (signedInFetch: SignedInFetch, photo: PickedPhoto, readFile: typeof fetch = fetch): Promise<ProfileResult> =>
  requestProfile(async () => {
    const bytes = await (await readFile(photo.uri)).blob()
    return signedInFetch('/me/profile/photo', {
      method: 'PUT', headers: { 'content-type': photo.mimeType ?? 'image/jpeg' }, body: bytes,
    })
  })

async function requestProfile(send: () => Promise<Response>): Promise<ProfileResult> {
  let answer: Response
  try {
    answer = await send()
  } catch {
    return { isSaved: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (!answer.ok) {
    const error = apiErrorSchema.safeParse(json)
    return { isSaved: false, message: error.success ? error.data.message : UNEXPECTED }
  }
  const profile = ownProfileSchema.safeParse(json)
  return profile.success ? { isSaved: true, profile: profile.data } : { isSaved: false, message: UNEXPECTED }
}
