import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { profileLink, profileUpdateRequestSchema, type ApiError, type OwnProfile, type SessionUser, type UserProfile } from '@partiful-clone/shared'
import { block, isBlocked, readBlockList, unblock } from './blocks.ts'
import type { Database } from './database.ts'
import { follow, readFollowCounts, unfollow, type FollowCounts } from './follows.ts'
import { IMAGE_CONTENT_TYPES } from './images.ts'
import { optOut, readOptOutList, removeOptOut } from './opt-outs.ts'
import type { ObjectStorage } from './object-storage.ts'
import { users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

type UserRow = typeof users.$inferSelect

/**
 * The signed-in User's own profile, set up after sign up and editable later, other Users' profiles, and the User's Block List
 * and Opt-Out List.
 */
export function registerProfileRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string, objectStorage: ObjectStorage): void {
  const requireSignedInUser = async (request: FastifyRequest, reply: FastifyReply): Promise<SessionUser | undefined> => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) await reply.code(401).send(unauthenticated)
    return user
  }

  app.get('/me/profile', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const [user] = await db.select().from(users).where(eq(users.id, signedIn.id))
    return user === undefined ? reply.code(401).send(unauthenticated) : toOwnProfile(user)
  })

  app.patch('/me/profile', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const parsed = profileUpdateRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    const { phone, ...fields } = parsed.data
    const [user] = await db.update(users)
      .set({ ...fields, ...(phone === undefined ? {} : { phoneE164: phone }) })
      .where(eq(users.id, signedIn.id))
      .returning()
    return user === undefined ? reply.code(401).send(unauthenticated) : toOwnProfile(user)
  })

  app.put('/me/profile/photo', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const contentType = request.headers['content-type']?.split(';')[0]?.trim() ?? ''
    if (!IMAGE_CONTENT_TYPES.includes(contentType) || !Buffer.isBuffer(request.body)) {
      return reply.code(415).send({ error: 'unsupported_photo', message: 'Choose a JPEG, PNG, HEIC or WebP photo' } satisfies ApiError)
    }

    const avatarKey = randomUUID()
    await objectStorage.putObject(avatarStorageKey(avatarKey), request.body, contentType)
    const [previous] = await db.select({ avatarKey: users.avatarKey }).from(users).where(eq(users.id, signedIn.id))
    const [user] = await db.update(users).set({ avatarKey }).where(eq(users.id, signedIn.id)).returning()
    if (previous?.avatarKey) await objectStorage.deleteObject(avatarStorageKey(previous.avatarKey))
    return user === undefined ? reply.code(401).send(unauthenticated) : toOwnProfile(user)
  })

  app.get<{ Params: { key: string } }>('/avatars/:key', async (request, reply) => {
    const key = z.uuid().safeParse(request.params.key)
    const photo = key.success ? await objectStorage.readObject(avatarStorageKey(key.data)) : undefined
    if (photo === undefined) return reply.code(404).send({ error: 'photo_not_found', message: 'This photo does not exist' } satisfies ApiError)
    return reply.type(photo.contentType).header('cache-control', 'public, max-age=31536000, immutable').send(Buffer.from(photo.body))
  })

  /** The User `id` as the viewer may see them, or `undefined` after answering 404: a User who Blocks the viewer does not exist for them. */
  const requireUser = async (id: string, viewerId: string, reply: FastifyReply): Promise<UserRow | undefined> => {
    const user = await findUser(db, id, reply)
    if (user === undefined) return undefined
    if (await isBlocked(db, user.id, viewerId)) {
      await reply.code(404).send(USER_NOT_FOUND)
      return undefined
    }
    return user
  }

  app.get<{ Params: { id: string } }>('/users/:id', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const user = await requireUser(request.params.id, signedIn.id, reply)
    if (user === undefined) return reply
    return toUserProfile(user, await readFollowCounts(db, user.id, signedIn.id), await isBlocked(db, signedIn.id, user.id))
  })

  app.put<{ Params: { id: string } }>('/users/:id/follow', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const user = await requireUser(request.params.id, signedIn.id, reply)
    if (user === undefined) return reply
    if (user.id === signedIn.id) {
      return reply.code(400).send({ error: 'cannot_follow_yourself', message: 'You can\'t Follow yourself' } satisfies ApiError)
    }
    await follow(db, signedIn.id, user.id)
    return toUserProfile(user, await readFollowCounts(db, user.id, signedIn.id), await isBlocked(db, signedIn.id, user.id))
  })

  app.delete<{ Params: { id: string } }>('/users/:id/follow', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const user = await requireUser(request.params.id, signedIn.id, reply)
    if (user === undefined) return reply
    await unfollow(db, signedIn.id, user.id)
    return toUserProfile(user, await readFollowCounts(db, user.id, signedIn.id), await isBlocked(db, signedIn.id, user.id))
  })

  registerBlockAndOptOutRoutes(app, db, requireSignedInUser)
}

/** Block and unblock a User, Opt-Out of and back into a Host's invites, and the signed-in User's Block List and Opt-Out List. */
function registerBlockAndOptOutRoutes(
  app: FastifyInstance,
  db: Database,
  requireSignedInUser: (request: FastifyRequest, reply: FastifyReply) => Promise<SessionUser | undefined>,
): void {
  // A blocked User may still Block the blocker back, though the blocker's profile is hidden from them.
  app.put<{ Params: { id: string } }>('/users/:id/block', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const user = await findUser(db, request.params.id, reply)
    if (user === undefined) return reply
    if (user.id === signedIn.id) {
      return reply.code(400).send({ error: 'cannot_block_yourself', message: 'You can\'t Block yourself' } satisfies ApiError)
    }
    await block(db, signedIn.id, user.id)
    return reply.code(204).send()
  })

  app.delete<{ Params: { id: string } }>('/users/:id/block', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const user = await findUser(db, request.params.id, reply)
    if (user === undefined) return reply
    await unblock(db, signedIn.id, user.id)
    return reply.code(204).send()
  })

  app.get('/me/blocks', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply
    return readBlockList(db, signedIn.id)
  })

  app.put<{ Params: { id: string } }>('/users/:id/opt-out', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const host = await findUser(db, request.params.id, reply)
    if (host === undefined) return reply
    if (host.id === signedIn.id) {
      return reply.code(400).send({ error: 'cannot_opt_out_of_yourself', message: 'You can\'t Opt-Out of your own invites' } satisfies ApiError)
    }
    await optOut(db, signedIn.id, host.id)
    return reply.code(204).send()
  })

  app.delete<{ Params: { id: string } }>('/users/:id/opt-out', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const host = await findUser(db, request.params.id, reply)
    if (host === undefined) return reply
    await removeOptOut(db, signedIn.id, host.id)
    return reply.code(204).send()
  })

  app.get('/me/opt-outs', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply
    return readOptOutList(db, signedIn.id)
  })
}

/** The User `id`, or `undefined` after answering 404. */
async function findUser(db: Database, id: string, reply: FastifyReply): Promise<UserRow | undefined> {
  const parsed = z.uuid().safeParse(id)
  const [user] = parsed.success ? await db.select().from(users).where(eq(users.id, parsed.data)) : []
  if (user === undefined) await reply.code(404).send(USER_NOT_FOUND)
  return user
}

const USER_NOT_FOUND: ApiError = { error: 'user_not_found', message: 'This User does not exist' }

/** Avatars (of Users and of Communities) live under their own prefix in object storage, keyed by a random id per upload. */
export const avatarStorageKey = (avatarKey: string) => `avatars/${avatarKey}`

const unauthenticated: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }

function toOwnProfile(user: UserRow): OwnProfile {
  return {
    id: user.id,
    email: user.email,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: avatarUrl(user),
    birthday: user.birthday,
    phone: user.phoneE164,
    joinedAt: user.createdAt.toISOString(),
  }
}

/** Another User's view of `user`: the birthday without its year, no phone number or email, its Followers, and whether the viewer Blocks them. */
function toUserProfile(user: UserRow, followCounts: FollowCounts, viewerBlocks: boolean): UserProfile {
  const [, month, day] = user.birthday?.split('-').map(Number) ?? []
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: avatarUrl(user),
    birthday: month === undefined || day === undefined ? null : { month, day },
    joinedAt: user.createdAt.toISOString(),
    link: profileLink(user.id),
    ...followCounts,
    viewerBlocks,
  }
}

const avatarUrl = (user: UserRow) => user.avatarKey === null ? null : `/avatars/${user.avatarKey}`
