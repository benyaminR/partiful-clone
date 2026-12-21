import { apiErrorSchema, photoAlbumSchema, photoSchema, type Photo, type PhotoAlbum } from '@partiful-clone/shared'
import type { PickedPhoto } from '@/features/profile/profile-api'

/** What the API made of a request: the answer, or a message to show. */
export type PhotoAlbumApiResult<Answer> = ({ isOk: true } & Answer) | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

/** The Event's Photo Album as the signed-in User sees it. `fetcher` must prove the signed-in User (see `createAuthorizedFetch`). */
export async function fetchPhotoAlbum(apiUrl: string, eventId: string, fetcher: typeof fetch): Promise<PhotoAlbumApiResult<{ album: PhotoAlbum }>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/album`, { method: 'GET' })
  if (!result.isOk) return result
  const album = photoAlbumSchema.safeParse(result.json)
  return album.success ? { isOk: true, album: album.data } : { isOk: false, message: UNEXPECTED }
}

/** Uploads a photo from the library or camera to the Event's Photo Album. `readFile` reads the picked photo's local file. */
export async function uploadPhoto(
  apiUrl: string, eventId: string, picked: PickedPhoto, fetcher: typeof fetch, readFile: typeof fetch = fetch,
): Promise<PhotoAlbumApiResult<{ photo: Photo }>> {
  let bytes: Blob
  try {
    bytes = await (await readFile(picked.uri)).blob()
  } catch {
    return { isOk: false, message: UNEXPECTED }
  }
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/album/photos`, {
    method: 'POST', headers: { 'content-type': picked.mimeType ?? 'image/jpeg' }, body: bytes,
  })
  if (!result.isOk) return result
  const photo = photoSchema.safeParse(result.json)
  return photo.success ? { isOk: true, photo: photo.data } : { isOk: false, message: UNEXPECTED }
}

/** Deletes a photo from the Event's Photo Album: a Host or Cohost may delete any, its uploader their own. */
export async function deletePhoto(apiUrl: string, eventId: string, photoId: string, fetcher: typeof fetch): Promise<PhotoAlbumApiResult<object>> {
  const result = await requestJson(fetcher, `${apiUrl}/events/${eventId}/album/photos/${photoId}`, { method: 'DELETE' })
  return result.isOk ? { isOk: true } : result
}

async function requestJson(fetcher: typeof fetch, url: string, init: RequestInit): Promise<PhotoAlbumApiResult<{ json: unknown }>> {
  let answer: Response
  try {
    answer = await fetcher(url, init)
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (answer.ok) return { isOk: true, json }
  const error = apiErrorSchema.safeParse(json)
  return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
}
