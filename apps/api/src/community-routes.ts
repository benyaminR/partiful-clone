import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { addCommunityMemberRequestSchema, communityRoleRequestSchema, createCommunityRequestSchema, joinCommunityRequestSchema, type ApiError, type SessionUser } from '@partiful-clone/shared'
import { addCommunityMember, addToCommunity, areMutuals, createCommunity, findCommunity, findVisibleCommunity, managesCommunityMembers, readAddableMutuals, readCommunityMembers, readCommunityPage, readCommunityRole, readMyCommunities, removeCommunityMember, setCommunityAvatar, setCommunityRole } from './communities.ts'
import type { Database } from './database.ts'
import { readLinkedEvents } from './event-routes.ts'
import { IMAGE_CONTENT_TYPES } from './images.ts'
import type { ObjectStorage } from './object-storage.ts'
import { readCommunityPhotos } from './photo-album.ts'
import { avatarStorageKey } from './profile-routes.ts'
import { users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

/** Create Communities, view them, and manage their Community Members. */
export function registerCommunityRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string, objectStorage: ObjectStorage): void {
  const requireSignedInUser = (request: FastifyRequest, reply: FastifyReply) => requireSignedInUserOf(request, reply, accessTokenSecret)
  const findCommunityFor = (id: string, user: SessionUser, inviteToken?: string) => findVisibleCommunityFor(db, id, user, inviteToken)

  /** The role of the Community Member the path names; `undefined` when they are not one. */
  const readMemberRole = async (communityId: string, id: string) => {
    const userId = z.uuid().safeParse(id)
    return userId.success ? readCommunityRole(db, communityId, userId.data) : undefined
  }

  app.post('/communities', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const parsed = createCommunityRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))

    const community = await findCommunity(db, await createCommunity(db, user.id, parsed.data))
    return reply.code(201).send(await readCommunityPage(db, community!, user.id))
  })

  app.get('/me/communities', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply
    return readMyCommunities(db, user.id)
  })

  app.get<{ Params: { id: string }, Querystring: { invite?: string } }>('/communities/:id', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const community = await findCommunityFor(request.params.id, user, request.query.invite)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    return readCommunityPage(db, community, user.id)
  })

  app.post<{ Params: { id: string } }>('/communities/:id/join', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const parsed = joinCommunityRequestSchema.safeParse(request.body ?? {})
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))
    const community = await findCommunityFor(request.params.id, user, parsed.data.inviteToken)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)

    await addCommunityMember(db, community.id, user.id)
    return readCommunityPage(db, community, user.id)
  })

  app.put<{ Params: { id: string } }>('/communities/:id/avatar', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const community = await findCommunityFor(request.params.id, user)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    if (!managesCommunityMembers(await readCommunityRole(db, community.id, user.id))) return reply.code(403).send(NOT_A_COMMUNITY_ADMIN)
    const contentType = request.headers['content-type']?.split(';')[0]?.trim() ?? ''
    if (!IMAGE_CONTENT_TYPES.includes(contentType) || !Buffer.isBuffer(request.body)) {
      return reply.code(415).send({ error: 'unsupported_photo', message: 'Choose a JPEG, PNG, HEIC or WebP photo' } satisfies ApiError)
    }

    const avatarKey = randomUUID()
    await objectStorage.putObject(avatarStorageKey(avatarKey), request.body, contentType)
    const updated = await setCommunityAvatar(db, community.id, avatarKey)
    if (community.avatarKey !== null) await objectStorage.deleteObject(avatarStorageKey(community.avatarKey))
    return readCommunityPage(db, updated!, user.id)
  })

  app.get<{ Params: { id: string } }>('/communities/:id/members', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const community = await findCommunityFor(request.params.id, user)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    return readCommunityMembers(db, community.id)
  })

  app.put<{ Params: { id: string, userId: string } }>('/communities/:id/members/:userId', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const community = await findCommunityFor(request.params.id, user)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    if (!managesCommunityMembers(await readCommunityRole(db, community.id, user.id))) return reply.code(403).send(NOT_A_COMMUNITY_ADMIN)
    const parsed = communityRoleRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))
    const memberRole = await readMemberRole(community.id, request.params.userId)
    if (memberRole === undefined) return reply.code(404).send(NOT_A_COMMUNITY_MEMBER)
    if (memberRole === 'Owner') return reply.code(409).send(COMMUNITY_OWNER)

    await setCommunityRole(db, community.id, request.params.userId, parsed.data.role)
    return readCommunityMembers(db, community.id)
  })

  app.get<{ Params: { id: string } }>('/communities/:id/mutuals', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const community = await findCommunityFor(request.params.id, user)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    if (!managesCommunityMembers(await readCommunityRole(db, community.id, user.id))) return reply.code(403).send(NOT_A_COMMUNITY_ADMIN)
    return readAddableMutuals(db, community.id, user.id)
  })

  app.post<{ Params: { id: string } }>('/communities/:id/members', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const community = await findCommunityFor(request.params.id, user)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    if (!managesCommunityMembers(await readCommunityRole(db, community.id, user.id))) return reply.code(403).send(NOT_A_COMMUNITY_ADMIN)
    const parsed = addCommunityMemberRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error.issues[0]?.message))
    const [added] = await db.select({ id: users.id }).from(users).where(eq(users.id, parsed.data.userId))
    if (added === undefined) return reply.code(404).send(USER_NOT_FOUND)
    const isCommunityMember = await readCommunityRole(db, community.id, added.id) !== undefined
    if (!isCommunityMember && !await areMutuals(db, user.id, added.id)) return reply.code(403).send(NOT_A_MUTUAL)

    await addToCommunity(db, community, added.id, user)
    return readCommunityMembers(db, community.id)
  })

  // Owners and Admins remove Community Members; any Member but the Owner may remove themselves, leaving the Community.
  app.delete<{ Params: { id: string, userId: string } }>('/communities/:id/members/:userId', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const community = await findCommunityFor(request.params.id, user)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    const isLeaving = request.params.userId === user.id
    if (!isLeaving && !managesCommunityMembers(await readCommunityRole(db, community.id, user.id))) return reply.code(403).send(NOT_A_COMMUNITY_ADMIN)
    const memberRole = await readMemberRole(community.id, request.params.userId)
    if (memberRole === undefined) return reply.code(404).send(NOT_A_COMMUNITY_MEMBER)
    if (memberRole === 'Owner') return reply.code(409).send(COMMUNITY_OWNER)

    await removeCommunityMember(db, community.id, request.params.userId)
    return readCommunityMembers(db, community.id)
  })
}

/** A Community's Events and Photos tabs. */
export function registerCommunityTabRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string, clock: () => Date): void {
  app.get<{ Params: { id: string } }>('/communities/:id/events', async (request, reply) => {
    const user = await requireSignedInUserOf(request, reply, accessTokenSecret)
    if (user === undefined) return reply

    const community = await findVisibleCommunityFor(db, request.params.id, user)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    return readLinkedEvents(db, community.id, user, clock())
  })

  app.get<{ Params: { id: string } }>('/communities/:id/photos', async (request, reply) => {
    const user = await requireSignedInUserOf(request, reply, accessTokenSecret)
    if (user === undefined) return reply

    const community = await findVisibleCommunityFor(db, request.params.id, user)
    if (community === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
    const isCommunityMember = await readCommunityRole(db, community.id, user.id) !== undefined
    return readCommunityPhotos(db, community.id, isCommunityMember)
  })
}

/** The signed-in User, or `undefined` after answering 401. */
async function requireSignedInUserOf(request: FastifyRequest, reply: FastifyReply, accessTokenSecret: string): Promise<SessionUser | undefined> {
  const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
  if (user === undefined) await reply.code(401).send(UNAUTHENTICATED)
  return user
}

/** The Community the path names, if it exists and the User may see it. */
async function findVisibleCommunityFor(db: Database, id: string, user: SessionUser, inviteToken?: string) {
  const communityId = z.uuid().safeParse(id)
  return communityId.success ? findVisibleCommunity(db, communityId.data, user.id, inviteToken) : undefined
}

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }

const invalidRequest = (message = 'The request is invalid'): ApiError => ({ error: 'invalid_request', message })

export const COMMUNITY_NOT_FOUND: ApiError = { error: 'community_not_found', message: 'This Community does not exist' }

const NOT_A_COMMUNITY_ADMIN: ApiError = { error: 'not_a_community_admin', message: 'Only the Owner and Admins can manage Community Members' }

const NOT_A_COMMUNITY_MEMBER: ApiError = { error: 'not_a_community_member', message: 'This User is not a Community Member' }

const COMMUNITY_OWNER: ApiError = { error: 'community_owner', message: 'The Owner stays the Owner' }

const NOT_A_MUTUAL: ApiError = { error: 'not_a_mutual', message: 'Add your Mutuals, or share the Community Invite Link' }

const USER_NOT_FOUND: ApiError = { error: 'user_not_found', message: 'This User does not exist' }
