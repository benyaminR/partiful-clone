import type { FastifyInstance, FastifyReply } from 'fastify'
import { and, asc, eq } from 'drizzle-orm'
import { createEventRequestSchema, updateEventRequestSchema, type ApiError, type Event, type SessionUser } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { events, users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Create, edit, publish and view Events, and show the Events a User hosts. */
export function registerEventRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string): void {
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
    return reply.code(201).send(await findEvent(db, created!.id, user))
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
    return findEvent(db, event.id, user)
  })

  app.put<{ Params: { id: string } }>('/events/:id', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = updateEventRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    const { title, startsAt, endsAt, timezone, locationText, description, titleFont, theme, effect } = parsed.data
    await db.update(events).set({
      title,
      startsAt: new Date(startsAt),
      endsAt: endsAt === undefined ? null : new Date(endsAt),
      timezone,
      locationText: locationText ?? null,
      description: description ?? null,
      titleFont,
      theme,
      effect,
    }).where(eq(events.id, event.id))
    return findEvent(db, event.id, user)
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

    const rows = await selectEvents(db).where(eq(events.hostId, user.id)).orderBy(asc(events.startsAt), asc(events.createdAt))
    return { events: rows.map((row) => toEvent(row, user)) }
  })
}

const EVENT_NOT_FOUND: ApiError = { error: 'event_not_found', message: 'This Event does not exist' }

const NOT_A_HOST: ApiError = { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' }

/** The Event with `id` if `viewer` may see it: Drafts are visible only to their Hosts. */
async function findVisibleEvent(db: Database, id: string, viewer: SessionUser): Promise<Event | undefined> {
  if (!UUID.test(id)) return undefined
  const event = await findEvent(db, id, viewer)
  if (event === undefined || (event.status === 'Draft' && event.viewerRole === null)) return undefined
  return event
}

async function findEvent(db: Database, id: string, viewer: SessionUser): Promise<Event | undefined> {
  const [row] = await selectEvents(db).where(eq(events.id, id))
  return row === undefined ? undefined : toEvent(row, viewer)
}

const selectEvents = (db: Database) => db.select({ event: events, hostEmail: users.email })
  .from(events)
  .innerJoin(users, eq(users.id, events.hostId))

/** The Event as `viewer` sees it. Cohosts do not exist yet, so the only host role is the Host's. */
function toEvent({ event, hostEmail }: { event: typeof events.$inferSelect, hostEmail: string }, viewer: SessionUser): Event {
  return {
    id: event.id,
    status: event.status,
    title: event.title,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    timezone: event.timezone,
    locationText: event.locationText,
    description: event.description,
    titleFont: event.titleFont,
    theme: event.theme,
    effect: event.effect,
    // Users have no names until profile setup; until then the Host shows as their email's name.
    host: { id: event.hostId, displayName: hostEmail.slice(0, hostEmail.indexOf('@')) },
    viewerRole: event.hostId === viewer.id ? 'Host' : null,
  }
}
