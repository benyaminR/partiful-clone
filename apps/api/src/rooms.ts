import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm'
import { DEFAULT_ROOMS, giphyGifUrl, type CommunityRole, type CommunityRooms, type Room, type RoomHistory, type RoomMessage } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { displayNameOf } from './guests.ts'
import type { Transaction } from './notifications.ts'
import { communityMembers, roomMessageMentions, roomMessages, roomPhotos, rooms, users } from './schema.ts'

type RoomRow = typeof rooms.$inferSelect

/** Gives a new Community its default Rooms: Announcements, where only the Owner and Admins post, and General. */
export async function createDefaultRooms(tx: Transaction, communityId: string): Promise<void> {
  await tx.insert(rooms).values(DEFAULT_ROOMS.map(({ name, onlyAdminsPost }) => ({ communityId, name, onlyAdminsPost })))
}

/** Whether a Community Member with `role` may post in the Room: any Community Member, unless only the Owner and Admins post in it. */
export function canPostIn(room: Pick<RoomRow, 'onlyAdminsPost'>, role: CommunityRole | undefined): boolean {
  if (role === undefined) return false
  return !room.onlyAdminsPost || role === 'Owner' || role === 'Admin'
}

/**
 * The Community's Rooms as a viewer with `viewerRole` sees them, in the order they were made. The default Rooms are made
 * together, Announcements first.
 */
export async function readCommunityRooms(db: Database, communityId: string, viewerRole: CommunityRole | undefined): Promise<CommunityRooms> {
  const rows = await db.select().from(rooms).where(eq(rooms.communityId, communityId))
    .orderBy(asc(rooms.createdAt), desc(rooms.onlyAdminsPost), asc(rooms.name))
  return { rooms: rows.map((row) => toRoom(row, viewerRole)) }
}

/** Makes a Room in the Community where every Community Member posts; `undefined` when the Community has a Room of that name already. */
export async function createRoom(db: Database, communityId: string, name: string): Promise<RoomRow | undefined> {
  const [room] = await db.insert(rooms).values({ communityId, name }).onConflictDoNothing().returning()
  return room
}

export const toRoom = (room: RoomRow, viewerRole: CommunityRole | undefined): Room => ({
  id: room.id,
  communityId: room.communityId,
  name: room.name,
  onlyAdminsPost: room.onlyAdminsPost,
  viewerCanPost: canPostIn(room, viewerRole),
})

/** The Room with `roomId`, if there is one. */
export async function findRoom(db: Database, roomId: string): Promise<RoomRow | undefined> {
  const [room] = await db.select().from(rooms).where(eq(rooms.id, roomId))
  return room
}

/** Which of the Users are Members of the Community. */
export async function readCommunityMemberIds(db: Database, communityId: string, userIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set()
  const rows = await db.select({ userId: communityMembers.userId }).from(communityMembers)
    .where(and(eq(communityMembers.communityId, communityId), inArray(communityMembers.userId, userIds)))
  return new Set(rows.map(({ userId }) => userId))
}

/** Posts `authorId`'s Room Message in the Room, mentioning `mentionedUserIds`. */
export async function postRoomMessage(
  db: Database,
  { roomId, authorId, text, gifId, photoId, mentionedUserIds = [] }: {
    roomId: string, authorId: string, text: string, gifId?: string, photoId?: string, mentionedUserIds?: string[]
  },
): Promise<RoomMessage> {
  const id = await db.transaction(async (tx) => {
    const [posted] = await tx.insert(roomMessages)
      .values({ roomId, authorId, text, gifId: gifId ?? null, roomPhotoId: photoId ?? null })
      .returning({ id: roomMessages.id })
    if (mentionedUserIds.length > 0) await tx.insert(roomMessageMentions).values(mentionedUserIds.map((userId) => ({ roomMessageId: posted!.id, userId })))
    return posted!.id
  })
  const [row] = await selectRoomMessages(db).where(eq(roomMessages.id, id))
  return toRoomMessage(row!, (await readMentions(db, [id])).get(id) ?? [])
}

/** The Users each of the Room Messages with `roomMessageIds` mentions, by Room Message id. */
async function readMentions(db: Database, roomMessageIds: string[]): Promise<Map<string, RoomMessage['mentions']>> {
  const mentioned = new Map<string, RoomMessage['mentions']>()
  if (roomMessageIds.length === 0) return mentioned
  const rows = await db.select({ roomMessageId: roomMessageMentions.roomMessageId, id: users.id, email: users.email }).from(roomMessageMentions)
    .innerJoin(users, eq(users.id, roomMessageMentions.userId))
    .where(inArray(roomMessageMentions.roomMessageId, roomMessageIds))
  for (const { roomMessageId, id, email } of rows) mentioned.set(roomMessageId, [...mentioned.get(roomMessageId) ?? [], { id, displayName: displayNameOf(email) }])
  return mentioned
}

/**
 * A page of the Room's history: its `limit` newest Room Messages, or the `limit` posted before the Room Message `before`;
 * newest first. `undefined` when `before` is no Room Message of the Room.
 */
export async function readRoomHistory(db: Database, roomId: string, { before, limit }: { before?: string, limit: number }): Promise<RoomHistory | undefined> {
  if (before !== undefined) {
    const [cursor] = await db.select({ id: roomMessages.id }).from(roomMessages).where(and(eq(roomMessages.id, before), eq(roomMessages.roomId, roomId)))
    if (cursor === undefined) return undefined
  }
  // The cursor's `created_at` is compared in SQL: a JavaScript Date would drop its microseconds.
  const rows = await selectRoomMessages(db)
    .where(and(
      eq(roomMessages.roomId, roomId),
      before === undefined
        ? undefined
        : sql`(${roomMessages.createdAt}, ${roomMessages.id}) < (select "created_at", "id" from "room_messages" where "id" = ${before})`,
    ))
    .orderBy(desc(roomMessages.createdAt), desc(roomMessages.id))
    .limit(limit + 1)
  const page = rows.slice(0, limit)
  const mentioned = await readMentions(db, page.map(({ message }) => message.id))
  return {
    messages: page.map((row) => toRoomMessage(row, mentioned.get(row.message.id) ?? [])),
    olderCursor: rows.length > limit ? page.at(-1)!.message.id : null,
  }
}

const selectRoomMessages = (db: Database) => db.select({ message: roomMessages, authorEmail: users.email })
  .from(roomMessages)
  .innerJoin(users, eq(users.id, roomMessages.authorId))
  .$dynamic()

function toRoomMessage({ message, authorEmail }: { message: typeof roomMessages.$inferSelect, authorEmail: string }, mentioned: RoomMessage['mentions']): RoomMessage {
  return {
    id: message.id,
    roomId: message.roomId,
    author: { id: message.authorId, displayName: displayNameOf(authorEmail) },
    text: message.text,
    gif: message.gifId === null ? null : { id: message.gifId, url: giphyGifUrl(message.gifId) },
    photo: message.roomPhotoId === null ? null : { url: roomPhotoUrl(message.roomPhotoId) },
    mentions: mentioned,
    createdAt: message.createdAt.toISOString(),
  }
}

/** Records a Room Photo `uploaderId` uploaded to the Room; its image goes to object storage under the key `roomPhotoStorageKey` gives. */
export async function addRoomPhoto(db: Database, roomId: string, uploaderId: string): Promise<string> {
  const [photo] = await db.insert(roomPhotos).values({ roomId, uploaderId }).returning({ id: roomPhotos.id })
  return photo!.id
}

/** Whether the Room Photo with `id` was uploaded to the Room by `uploaderId`, who alone may show it. */
export async function isOwnRoomPhoto(db: Database, { roomId, uploaderId, id }: { roomId: string, uploaderId: string, id: string }): Promise<boolean> {
  const [photo] = await db.select({ id: roomPhotos.id }).from(roomPhotos)
    .where(and(eq(roomPhotos.id, id), eq(roomPhotos.roomId, roomId), eq(roomPhotos.uploaderId, uploaderId)))
  return photo !== undefined
}

/** The object-storage key of the Room Photo's image. */
export const roomPhotoStorageKey = (id: string) => `room-photos/${id}`

/** Where the API serves the Room Photo's image. */
export const roomPhotoUrl = (id: string) => `/room-photos/${id}`
