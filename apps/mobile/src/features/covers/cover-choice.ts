import type { Event, PosterId } from '@partiful-clone/shared'
import { choosePoster, uploadCover, type EventApiResult } from '@/features/events/event-api'
import type { PickedPhoto } from '@/features/profile/profile-api'

/** The Cover a Host picked in the Cover picker: a Poster from the library, or an image from their device to upload. */
export type CoverChoice = { kind: 'Poster', posterId: PosterId } | { kind: 'Upload', image: PickedPhoto }

/** Makes `choice` the Event's Cover. `readFile` reads a picked image's local file. */
export const saveCoverChoice = (
  apiUrl: string, eventId: string, choice: CoverChoice, fetcher: typeof fetch, readFile?: typeof fetch,
): Promise<EventApiResult<{ event: Event }>> =>
  choice.kind === 'Poster'
    ? choosePoster(apiUrl, eventId, choice.posterId, fetcher)
    : uploadCover(apiUrl, eventId, choice.image, fetcher, readFile)
