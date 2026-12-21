import {
  apiErrorSchema, communityRoomsSchema, roomHistorySchema, roomMessageSchema, roomPhotoSchema, roomSchema,
  type CreateRoomRequest, type Room, type RoomHistory, type RoomMessage, type RoomMessageRequest, type RoomPhoto,
} from '@partiful-clone/shared'
import type { PickedPhoto } from '@/features/profile/profile-api'

/** What the API made of a request: the answer, or a message to show. */
export type RoomApiResult<Answer> = ({ isOk: true } & Answer) | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

// Every `fetcher` below must prove the signed-in User (see `createAuthorizedFetch`).

/** The Community's Rooms, Announcements and General first. */
export const fetchCommunityRooms = (apiUrl: string, communityId: string, fetcher: typeof fetch): Promise<RoomApiResult<{ rooms: Room[] }>> =>
  requestAnswer(fetcher, `${apiUrl}/communities/${communityId}/rooms`, { method: 'GET' }, communityRoomsSchema, ({ rooms }) => ({ rooms }))

/** Makes a Room in the Community (Owners and Admins only). */
export const createRoom = (apiUrl: string, communityId: string, request: CreateRoomRequest, fetcher: typeof fetch): Promise<RoomApiResult<{ room: Room }>> =>
  requestAnswer(fetcher, `${apiUrl}/communities/${communityId}/rooms`, jsonRequest('POST', request), roomSchema, (room) => ({ room }))

/** The newest page of the Room's history, or the page before `before`, the cursor of the page read last. */
export const fetchRoomHistory = (apiUrl: string, roomId: string, before: string | undefined, fetcher: typeof fetch): Promise<RoomApiResult<{ history: RoomHistory }>> =>
  requestAnswer(
    fetcher, `${apiUrl}/rooms/${roomId}/messages${before === undefined ? '' : `?before=${encodeURIComponent(before)}`}`,
    { method: 'GET' }, roomHistorySchema, (history) => ({ history }),
  )

/** Posts a Room Message in the Room. */
export const postRoomMessage = (apiUrl: string, roomId: string, request: RoomMessageRequest, fetcher: typeof fetch): Promise<RoomApiResult<{ message: RoomMessage }>> =>
  requestAnswer(fetcher, `${apiUrl}/rooms/${roomId}/messages`, jsonRequest('POST', request), roomMessageSchema, (message) => ({ message }))

/** Uploads a photo to the Room as a Room Photo, for the viewer's next Room Message. `readFile` reads the picked photo's local file. */
export async function uploadRoomPhoto(
  apiUrl: string, roomId: string, picked: PickedPhoto, fetcher: typeof fetch, readFile: typeof fetch = fetch,
): Promise<RoomApiResult<{ photo: RoomPhoto }>> {
  let bytes: Blob
  try {
    bytes = await (await readFile(picked.uri)).blob()
  } catch {
    return { isOk: false, message: UNEXPECTED }
  }
  return requestAnswer(
    fetcher, `${apiUrl}/rooms/${roomId}/photos`, { method: 'POST', headers: { 'content-type': picked.mimeType ?? 'image/jpeg' }, body: bytes },
    roomPhotoSchema, (photo) => ({ photo }),
  )
}

const jsonRequest = (method: string, body: unknown): RequestInit => ({ method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

/** A shared schema the answer must match. */
interface AnswerSchema<Parsed> {
  safeParse: (json: unknown) => { success: true, data: Parsed } | { success: false }
}

async function requestAnswer<Parsed, Answer>(
  fetcher: typeof fetch, url: string, init: RequestInit, schema: AnswerSchema<Parsed>, toAnswer: (parsed: Parsed) => Answer,
): Promise<RoomApiResult<Answer>> {
  let answer: Response
  try {
    answer = await fetcher(url, init)
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (!answer.ok) {
    const error = apiErrorSchema.safeParse(json)
    return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
  }
  const parsed = schema.safeParse(json)
  return parsed.success ? { isOk: true, ...toAnswer(parsed.data) } : { isOk: false, message: UNEXPECTED }
}
