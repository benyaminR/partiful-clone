import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { profileUpdateRequestSchema, type ApiError, type OwnProfile, type SessionUser, type UserProfile } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import type { ObjectStorage } from './object-storage.ts'
import { users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

type UserRow = typeof users.$inferSelect

/** The signed-in User's own profile, set up after sign up and editable later, and other Users' profiles. */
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

  // Photos arrive as the raw bytes of the image, typed by their Content-Type.
  app.addContentTypeParser(PHOTO_CONTENT_TYPES, { parseAs: 'buffer', bodyLimit: MAX_PHOTO_BYTES }, (_request, body, done) => done(null, body))

  app.put('/me/profile/photo', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const contentType = request.headers['content-type']?.split(';')[0]?.trim() ?? ''
    if (!PHOTO_CONTENT_TYPES.includes(contentType) || !Buffer.isBuffer(request.body)) {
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

  app.get<{ Params: { id: string } }>('/users/:id', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const id = z.uuid().safeParse(request.params.id)
    const [user] = id.success ? await db.select().from(users).where(eq(users.id, id.data)) : []
    return user === undefined
      ? reply.code(404).send({ error: 'user_not_found', message: 'This User does not exist' } satisfies ApiError)
      : toUserProfile(user)
  })
}

/** The image types a profile photo may have: what the photo library and camera produce. */
const PHOTO_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/heic', 'image/webp']

const MAX_PHOTO_BYTES = 10 * 1024 * 1024

/** Avatars live under their own prefix in object storage, keyed by a random id per upload. */
const avatarStorageKey = (avatarKey: string) => `avatars/${avatarKey}`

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

/** Another User's view of `user`: the birthday without its year, and no phone number or email. */
function toUserProfile(user: UserRow): UserProfile {
  const [, month, day] = user.birthday?.split('-').map(Number) ?? []
  return {
    id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: avatarUrl(user),
    birthday: month === undefined || day === undefined ? null : { month, day },
    joinedAt: user.createdAt.toISOString(),
  }
}

const avatarUrl = (user: UserRow) => user.avatarKey === null ? null : `/avatars/${user.avatarKey}`
