import { z } from 'zod'
import { gifIdSchema } from './gifs.ts'

/** The most characters a Room's name may have. */
export const MAX_ROOM_NAME_LENGTH = 50

/** The most characters a Room Message may have. */
export const MAX_ROOM_MESSAGE_LENGTH = 2000

/** The most Users one Room Message may mention. */
export const MAX_ROOM_MESSAGE_MENTIONS = 20

/** The most Room Messages one page of a Room's history has, and how many it has by default. */
export const ROOM_HISTORY_PAGE_SIZE = 50

/** The Rooms every Community starts with: Announcements, where only its Owner and Admins post, and General. */
export const DEFAULT_ROOMS = [{ name: 'Announcements', onlyAdminsPost: true }, { name: 'General', onlyAdminsPost: false }] as const

/** A Room of a Community as the signed-in viewer sees it. */
export const roomSchema = z.object({
  id: z.uuid(),
  communityId: z.uuid(),
  name: z.string(),
  /** Only the Owner and Admins post in it, as in Announcements. */
  onlyAdminsPost: z.boolean(),
  /** Whether the viewer may post Room Messages in it: Community Members may, unless only Admins post. */
  viewerCanPost: z.boolean(),
})

export type Room = z.infer<typeof roomSchema>

/** `GET /communities/:id/rooms`: the Community's Rooms, Announcements and General first, then the others in the order they were made. */
export const communityRoomsSchema = z.object({
  rooms: z.array(roomSchema),
})

export type CommunityRooms = z.infer<typeof communityRoomsSchema>

/** `POST /communities/:id/rooms`: a new Room the Owner or an Admin makes, where every Community Member posts. */
export const createRoomRequestSchema = z.object({
  name: z.string().trim().min(1, { error: 'Give your Room a name' }).max(MAX_ROOM_NAME_LENGTH, { error: 'The name is too long' }),
})

export type CreateRoomRequest = z.input<typeof createRoomRequestSchema>

/** `POST /rooms/:id/messages`: a Room Message with text, a GIF, a Room Photo, or any of them. */
export const roomMessageRequestSchema = z.object({
  text: z.string().trim()
    .max(MAX_ROOM_MESSAGE_LENGTH, { error: `A Room Message is at most ${MAX_ROOM_MESSAGE_LENGTH} characters` })
    .default(''),
  /** A GIF from the GIF picker. */
  gifId: gifIdSchema.optional(),
  /** A Room Photo the author uploaded to the Room (`POST /rooms/:id/photos`). */
  photoId: z.uuid().optional(),
  /** The Community Members the text @mentions. */
  mentionedUserIds: z.array(z.uuid())
    .max(MAX_ROOM_MESSAGE_MENTIONS, { error: `A Room Message mentions at most ${MAX_ROOM_MESSAGE_MENTIONS} Users` })
    .optional(),
}).refine(({ text, gifId, photoId }) => text !== '' || gifId !== undefined || photoId !== undefined, { error: 'Write something to post', path: ['text'] })

export type RoomMessageRequest = z.input<typeof roomMessageRequestSchema>

/** A Room Message, as posted in its Room. */
export const roomMessageSchema = z.object({
  id: z.uuid(),
  roomId: z.uuid(),
  author: z.object({ id: z.uuid(), displayName: z.string() }),
  /** Empty for a Room Message of only a GIF or a Room Photo. */
  text: z.string(),
  gif: z.object({ id: z.string(), url: z.url() }).nullable(),
  /** The Room Photo, served from `url` on the API. */
  photo: z.object({ url: z.string() }).nullable(),
  /** The Community Members the Room Message mentions, each notified. */
  mentions: z.array(z.object({ id: z.uuid(), displayName: z.string() })),
  createdAt: z.iso.datetime(),
})

export type RoomMessage = z.infer<typeof roomMessageSchema>

/** `GET /rooms/:id/messages?before=&limit=`: the newest page of the Room's history, or the page before the cursor `before`. */
export const roomHistoryQuerySchema = z.object({
  /** The `olderCursor` of the page read before. */
  before: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(ROOM_HISTORY_PAGE_SIZE).default(ROOM_HISTORY_PAGE_SIZE),
})

export type RoomHistoryQuery = z.input<typeof roomHistoryQuerySchema>

/** A page of a Room's history: its Room Messages, newest first. */
export const roomHistorySchema = z.object({
  messages: z.array(roomMessageSchema),
  /** Reads the next, older page; `null` when there is none. */
  olderCursor: z.uuid().nullable(),
})

export type RoomHistory = z.infer<typeof roomHistorySchema>

/** What an open Room's socket (`/rooms/:id/live`) receives: each Room Message posted in it. */
export const roomUpdateSchema = z.object({
  kind: z.literal('Room Message posted'),
  message: roomMessageSchema,
})

export type RoomUpdate = z.infer<typeof roomUpdateSchema>

/** `POST /rooms/:id/photos`: a Room Photo uploaded to the Room, for the uploader's next Room Message to show. */
export const roomPhotoSchema = z.object({
  id: z.uuid(),
  /** Where the API serves the image. */
  url: z.string(),
})

export type RoomPhoto = z.infer<typeof roomPhotoSchema>
