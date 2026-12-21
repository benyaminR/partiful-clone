import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { and, asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { choosePosterRequestSchema, createEventRequestSchema, type ApiError, type Cover, type Event, type SessionUser } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { IMAGE_CONTENT_TYPES } from './images.ts'
import type { ObjectStorage } from './object-storage.ts'
import { events, users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Create, publish and view Events, set their Covers, and show the Events a User hosts. */
export function registerEventRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string, objectStorage: ObjectStorage): void {
  /** The signed-in User, or `undefined` after answering 401. */
  async function requireSignedInUser(authorization: string | undefined, reply: FastifyReply): Promise<SessionUser | undefined> {
    const user = await readSignedInUser(authorization, accessTokenSecret)
    if (user === undefined) await reply.code(401).send({ error: 'unauthenticated', message: 'Log in to continue' } satisfies ApiError)
    return user
  }

  app.post('/events', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const parsed = createEventRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    const { startsAt, endsAt, ...details } = parsed.data
    const [created] = await db.insert(events).values({
      ...details,
      hostId: user.id,
      startsAt: new Date(startsAt),
      endsAt: endsAt === undefined ? undefined : new Date(endsAt),
    }).returning({ id: events.id })
    return reply.code(201).send(await findEvent(db, created!.id))
  })

  app.post<{ Params: { id: string } }>('/events/:id/publish', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined || event.host.id !== user.id) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.status !== 'Draft') {
      return reply.code(409).send({ error: 'not_a_draft', message: 'Only a Draft can be published' } satisfies ApiError)
    }

    await db.update(events).set({ status: 'Published' }).where(and(eq(events.id, event.id), eq(events.status, 'Draft')))
    return findEvent(db, event.id)
  })

  /** The Event `id` if `user` hosts it, or `undefined` after answering 404. */
  async function requireHostedEvent(id: string, user: SessionUser, reply: FastifyReply): Promise<Event | undefined> {
    const event = await findVisibleEvent(db, id, user)
    if (event === undefined || event.host.id !== user.id) {
      await reply.code(404).send(EVENT_NOT_FOUND)
      return undefined
    }
    return event
  }

  /** Makes `cover` the Event's Cover, deleting the image of an earlier uploaded Cover. */
  async function replaceCover(eventId: string, cover: { coverPosterId: string | null, coverUploadKey: string | null }): Promise<Event | undefined> {
    const [previous] = await db.select({ coverUploadKey: events.coverUploadKey }).from(events).where(eq(events.id, eventId))
    await db.update(events).set(cover).where(eq(events.id, eventId))
    if (previous?.coverUploadKey) await objectStorage.deleteObject(coverStorageKey(previous.coverUploadKey))
    return findEvent(db, eventId)
  }

  app.put<{ Params: { id: string } }>('/events/:id/cover', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply
    const event = await requireHostedEvent(request.params.id, user, reply)
    if (event === undefined) return reply

    const parsed = choosePosterRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }
    return replaceCover(event.id, { coverPosterId: parsed.data.posterId, coverUploadKey: null })
  })

  app.put<{ Params: { id: string } }>('/events/:id/cover/upload', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply
    const event = await requireHostedEvent(request.params.id, user, reply)
    if (event === undefined) return reply

    const contentType = request.headers['content-type']?.split(';')[0]?.trim() ?? ''
    if (!IMAGE_CONTENT_TYPES.includes(contentType) || !Buffer.isBuffer(request.body)) {
      return reply.code(415).send({ error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' } satisfies ApiError)
    }

    const coverUploadKey = randomUUID()
    await objectStorage.putObject(coverStorageKey(coverUploadKey), request.body, contentType)
    return replaceCover(event.id, { coverPosterId: null, coverUploadKey })
  })

  app.get<{ Params: { key: string } }>('/covers/:key', async (request, reply) => {
    const key = z.uuid().safeParse(request.params.key)
    const image = key.success ? await objectStorage.readObject(coverStorageKey(key.data)) : undefined
    if (image === undefined) return reply.code(404).send({ error: 'cover_not_found', message: 'This Cover does not exist' } satisfies ApiError)
    return reply.type(image.contentType).header('cache-control', 'public, max-age=31536000, immutable').send(Buffer.from(image.body))
  })

  app.get<{ Params: { id: string } }>('/events/:id', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    return event ?? reply.code(404).send(EVENT_NOT_FOUND)
  })

  app.get('/home/hosting', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    return { events: await selectEvents(db).where(eq(events.hostId, user.id)).orderBy(asc(events.startsAt), asc(events.createdAt)).then((rows) => rows.map(toEvent)) }
  })
}

/** Uploaded Covers live under their own prefix in object storage, keyed by a random id per upload. */
const coverStorageKey = (coverUploadKey: string) => `covers/${coverUploadKey}`

const EVENT_NOT_FOUND: ApiError = { error: 'event_not_found', message: 'This Event does not exist' }

/** The Event with `id` if `viewer` may see it: Drafts are visible only to their Host (Cohosts do not exist yet). */
async function findVisibleEvent(db: Database, id: string, viewer: SessionUser): Promise<Event | undefined> {
  if (!UUID.test(id)) return undefined
  const event = await findEvent(db, id)
  if (event === undefined || (event.status === 'Draft' && event.host.id !== viewer.id)) return undefined
  return event
}

async function findEvent(db: Database, id: string): Promise<Event | undefined> {
  const [row] = await selectEvents(db).where(eq(events.id, id))
  return row === undefined ? undefined : toEvent(row)
}

const selectEvents = (db: Database) => db.select({ event: events, hostEmail: users.email })
  .from(events)
  .innerJoin(users, eq(users.id, events.hostId))

function toEvent({ event, hostEmail }: { event: typeof events.$inferSelect, hostEmail: string }): Event {
  return {
    id: event.id,
    status: event.status,
    title: event.title,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    timezone: event.timezone,
    locationText: event.locationText,
    description: event.description,
    // Users have no names until profile setup; until then the Host shows as their email's name.
    host: { id: event.hostId, displayName: hostEmail.slice(0, hostEmail.indexOf('@')) },
    cover: toCover(event),
  }
}

function toCover({ coverPosterId, coverUploadKey }: typeof events.$inferSelect): Cover | null {
  if (coverUploadKey !== null) return { kind: 'Upload', url: `/covers/${coverUploadKey}` }
  // Only ids from the library are ever stored: `PUT /events/:id/cover` rejects every other.
  if (coverPosterId !== null) return { kind: 'Poster', posterId: coverPosterId as Extract<Cover, { kind: 'Poster' }>['posterId'] }
  return null
}
