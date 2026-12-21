import type { Event, PosterId } from '@partiful-clone/shared'
import { pickGifCover, pickPoster, uploadCover, type EventApiResult } from '@/features/events/event-api'
import type { PickedPhoto } from '@/features/profile/profile-api'

/** The Cover a Host or a Card's author picked in the Cover picker: a Poster from the library, a GIF, or an image from their device to upload. */
export type PickedCover = { kind: 'Poster', posterId: PosterId } | { kind: 'Gif', gifId: string, url: string } | { kind: 'Upload', image: PickedPhoto }

/** Makes `cover` the Event's Cover. `readFile` reads a picked image's local file. */
export const savePickedCover = (
  apiUrl: string, eventId: string, cover: PickedCover, fetcher: typeof fetch, readFile?: typeof fetch,
): Promise<EventApiResult<{ event: Event }>> => {
  if (cover.kind === 'Poster') return pickPoster(apiUrl, eventId, cover.posterId, fetcher)
  if (cover.kind === 'Gif') return pickGifCover(apiUrl, eventId, cover.gifId, fetcher)
  return uploadCover(apiUrl, eventId, cover.image, fetcher, readFile)
}
