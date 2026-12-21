import { and, desc, eq, ne } from 'drizzle-orm'
import type { CommunityPhotos } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { displayNameOf } from './guests.ts'
import { events, photos, users } from './schema.ts'

/** Photo Album photos live under their own prefix in object storage, keyed by a random id per upload. */
export const photoStorageKey = (storageKey: string): string => `photos/${storageKey}`

/** Where the API serves a photo of a Photo Album. */
export const photoUrl = (storageKey: string): string => `/photos/${storageKey}`

/**
 * The Photos tab: the photos of the Photo Albums of the Community's Linked Events the viewer sees in its Events tab
 * (never a Draft's; for anyone but a Community Member, only Public Events'), newest first.
 */
export async function readCommunityPhotos(db: Database, communityId: string, isCommunityMember: boolean): Promise<CommunityPhotos> {
  const rows = await db.select({ photo: photos, uploaderEmail: users.email, eventTitle: events.title }).from(photos)
    .innerJoin(events, eq(events.id, photos.eventId))
    .innerJoin(users, eq(users.id, photos.uploaderId))
    .where(and(
      eq(events.communityId, communityId),
      ne(events.status, 'Draft'),
      isCommunityMember ? undefined : eq(events.visibility, 'Public'),
    ))
    .orderBy(desc(photos.createdAt))
  return {
    photos: rows.map(({ photo, uploaderEmail, eventTitle }) => ({
      id: photo.id,
      url: photoUrl(photo.storageKey),
      uploader: { id: photo.uploaderId, displayName: displayNameOf(uploaderEmail) },
      uploadedAt: photo.createdAt.toISOString(),
      eventId: photo.eventId,
      eventTitle,
    })),
  }
}
