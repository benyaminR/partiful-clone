import type { Event, PosterId } from '@partiful-clone/shared'
import { pickPoster, uploadCover, type EventApiResult } from '@/features/events/event-api'
import type { PickedPhoto } from '@/features/profile/profile-api'

/** The Cover a Host picked in the Cover picker: a Poster from the library, or an image from their device to upload. */
export type PickedCover = { kind: 'Poster', posterId: PosterId } | { kind: 'Upload', image: PickedPhoto }

/** Makes `cover` the Event's Cover. `readFile` reads a picked image's local file. */
export const savePickedCover = (
  apiUrl: string, eventId: string, cover: PickedCover, fetcher: typeof fetch, readFile?: typeof fetch,
): Promise<EventApiResult<{ event: Event }>> =>
  cover.kind === 'Poster'
    ? pickPoster(apiUrl, eventId, cover.posterId, fetcher)
    : uploadCover(apiUrl, eventId, cover.image, fetcher, readFile)
