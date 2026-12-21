import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { createRoomRequestSchema, roomHistoryQuerySchema, roomMessageRequestSchema, type ApiError, type CommunityRole, type RoomMessage, type RoomPhoto, type RoomUpdate, type SessionUser } from '@partiful-clone/shared'
import { findCommunity, findVisibleCommunity, managesCommunityMembers, readCommunityRole } from './communities.ts'
import { COMMUNITY_NOT_FOUND } from './community-routes.ts'
import type { Database } from './database.ts'
import { IMAGE_CONTENT_TYPES } from './images.ts'
import { registerLiveRoute, type LiveUpdates } from './live-updates.ts'
import { notify } from './notifications.ts'
import type { ObjectStorage } from './object-storage.ts'
import {
  addRoomPhoto, canPostIn, createRoom, findRoom, isOwnRoomPhoto, postRoomMessage, readCommunityMemberIds, readCommunityRooms, readRoomHistory, roomPhotoStorageKey,
  roomPhotoUrl, toRoom,
} from './rooms.ts'
import { readSignedInUser } from './sessions.ts'

type RoomRow = NonNullable<Awaited<ReturnType<typeof findRoom>>>
type CommunityRow = NonNullable<Awaited<ReturnType<typeof findCommunity>>>

/** A Community's Rooms: list and make them, read their history, post Room Messages and get them live while the Room is open. */
export function registerRoomRoutes(
  app: FastifyInstance, db: Database, accessTokenSecret: string, liveUpdates: LiveUpdates, objectStorage: ObjectStorage,
): void {
  /** The Community the path names, if it exists and the User may see it. */
  const findCommunityFor = async (id: string, user: SessionUser) => {
    const communityId = z.uuid().safeParse(id)
    return communityId.success ? findVisibleCommunity(db, communityId.data, user.id) : undefined
  }

  /** The Room the path names with its Community and the User's role in it, if the Room exists and the User may see its Community. */
  const findRoomFor = async (id: string, user: SessionUser): Promise<{ room: RoomRow, community: CommunityRow, role: CommunityRole | undefined } | undefined> => {
    const roomId = z.uuid().safeParse(id)
    const room = roomId.success ? await findRoom(db, roomId.data) : undefined
    const community = room === undefined ? undefined : await findVisibleCommunity(db, room.communityId, user.id)
    if (room === undefined || community === undefined) return undefined
    return { room, community, role: await readCommunityRole(db, community.id, user.id) }
  }

  /** Why the User may not post in the Room, if they may not: only Community Members post, and only the Owner and Admins where only Admins post. */
  const refusePosting = (room: RoomRow, role: CommunityRole | undefined): ApiError | undefined => {
    if (role === undefined) return NOT_IN_COMMUNITY
    return canPostIn(room, role) ? undefined : ONLY_ADMINS_POST
  }

  // Community Members may listen, as they may read the Room's history.
  registerLiveRoute<{ id: string }>(app, {
    path: '/rooms/:id/live',
    accessTokenSecret,
    liveUpdates,
    findTopic: async (user, { id }) => {
      const found = await findRoomFor(id, user)
      if (found === undefined) return { statusCode: 404, error: ROOM_NOT_FOUND }
      return found.role === undefined ? { statusCode: 403, error: NOT_IN_COMMUNITY } : { topic: roomTopic(found.room.id) }
    },
  })

  app.get<{ Params: { id: string } }>('/communities/:id/rooms', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const community = await findCommunityFor(request.params.id, user)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    return readCommunityRooms(db, community.id, await readCommunityRole(db, community.id, user.id))
  })

  // The Owner and Admins manage Rooms (SPEC 3.6).
  app.post<{ Params: { id: string } }>('/communities/:id/rooms', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const community = await findCommunityFor(request.params.id, user)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    const role = await readCommunityRole(db, community.id, user.id)
    if (!managesCommunityMembers(role)) return reply.code(403).send(NOT_A_ROOM_ADMIN)
    const parsed = createRoomRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))

    const room = await createRoom(db, community.id, parsed.data.name)
    if (room === undefined) return reply.code(409).send(ROOM_NAME_TAKEN)
    return reply.code(201).send(toRoom(room, role))
  })

  // Community Members read every Room's history, a page at a time.
  app.get<{ Params: { id: string } }>('/rooms/:id/messages', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const found = await findRoomFor(request.params.id, user)
    if (found === undefined) return reply.code(404).send(ROOM_NOT_FOUND)
    if (found.role === undefined) return reply.code(403).send(NOT_IN_COMMUNITY)
    const parsed = roomHistoryQuerySchema.safeParse(request.query)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))
    const history = await readRoomHistory(db, found.room.id, parsed.data)
    return history ?? reply.code(400).send(invalidRequest('This is not a page of this Room\'s history'))
  })

  app.post<{ Params: { id: string } }>('/rooms/:id/messages', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const found = await findRoomFor(request.params.id, user)
    if (found === undefined) return reply.code(404).send(ROOM_NOT_FOUND)
    const { room, community, role } = found
    const refused = refusePosting(room, role)
    if (refused !== undefined) return reply.code(403).send(refused)

    const parsed = roomMessageRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))
    const { photoId, mentionedUserIds } = parsed.data
    if (photoId !== undefined && !await isOwnRoomPhoto(db, { roomId: room.id, uploaderId: user.id, id: photoId })) {
      return reply.code(404).send(ROOM_PHOTO_NOT_FOUND)
    }
    const uniqueMentionedUserIds = [...new Set(mentionedUserIds)]
    const members = await readCommunityMemberIds(db, community.id, uniqueMentionedUserIds)
    if (!uniqueMentionedUserIds.every((id) => members.has(id) && id !== user.id)) return reply.code(400).send(CANNOT_MENTION)

    const message = await postRoomMessage(db, { roomId: room.id, authorId: user.id, ...parsed.data, mentionedUserIds: uniqueMentionedUserIds })
    await notifyMentioned(db, message, room, community)
    liveUpdates.publish(roomTopic(room.id), { kind: 'Room Message posted', message } satisfies RoomUpdate)
    return reply.code(201).send(message)
  })

  // A Room Photo arrives as its raw bytes, before the Room Message that shows it is posted.
  app.post<{ Params: { id: string } }>('/rooms/:id/photos', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const found = await findRoomFor(request.params.id, user)
    if (found === undefined) return reply.code(404).send(ROOM_NOT_FOUND)
    const refused = refusePosting(found.room, found.role)
    if (refused !== undefined) return reply.code(403).send(refused)

    const contentType = request.headers['content-type']?.split(';')[0]?.trim() ?? ''
    if (!IMAGE_CONTENT_TYPES.includes(contentType) || !Buffer.isBuffer(request.body)) {
      return reply.code(415).send({ error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' } satisfies ApiError)
    }

    const id = await addRoomPhoto(db, found.room.id, user.id)
    await objectStorage.putObject(roomPhotoStorageKey(id), request.body, contentType)
    return reply.code(201).send({ id, url: roomPhotoUrl(id) } satisfies RoomPhoto)
  })

  app.get<{ Params: { id: string } }>('/room-photos/:id', async (request, reply) => {
    const id = z.uuid().safeParse(request.params.id)
    const image = id.success ? await objectStorage.readObject(roomPhotoStorageKey(id.data)) : undefined
    if (image === undefined) return reply.code(404).send(ROOM_PHOTO_NOT_FOUND)
    return reply.type(image.contentType).header('cache-control', 'public, max-age=31536000, immutable').send(Buffer.from(image.body))
  })
}

/** Tells each Community Member the Room Message mentions. */
async function notifyMentioned(db: Database, message: RoomMessage, room: RoomRow, community: CommunityRow): Promise<void> {
  await notify(db, message.mentions.map(({ id }) => id), {
    kind: 'Mention',
    eventId: null,
    communityId: community.id,
    text: `${message.author.displayName} mentioned you in ${room.name} of ${community.name}`,
  })
}

/** The live topic of a Room. */
const roomTopic = (roomId: string) => `room:${roomId}`

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }

const invalidRequest = (message = 'The request is invalid'): ApiError => ({ error: 'invalid_request', message })

const NOT_A_ROOM_ADMIN: ApiError = { error: 'not_a_community_admin', message: 'Only the Owner and Admins can make Rooms' }

const ROOM_NAME_TAKEN: ApiError = { error: 'room_name_taken', message: 'This Community already has a Room of that name' }

const ROOM_NOT_FOUND: ApiError = { error: 'room_not_found', message: 'This Room does not exist' }

const NOT_IN_COMMUNITY: ApiError = { error: 'not_in_community', message: 'Join the Community to read and post in its Rooms' }

const ONLY_ADMINS_POST: ApiError = { error: 'only_admins_post', message: 'Only the Owner and Admins post in this Room' }

const ROOM_PHOTO_NOT_FOUND: ApiError = { error: 'room_photo_not_found', message: 'This Room Photo does not exist' }

const CANNOT_MENTION: ApiError = { error: 'cannot_mention', message: 'Mention only other Community Members' }
