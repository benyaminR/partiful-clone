import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { and, asc, eq, exists, gt, inArray, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import {
  createEventRequestSchema,
  eventLink,
  pickPosterRequestSchema,
  rsvpOptionsRequestSchema,
  rsvpRequestSchema,
  updateEventRequestSchema,
  type ApiError,
  type Cover,
  type Event,
  type EventPage,
  type GuestStatus,
  type LocationCoordinates,
  type SessionUser,
} from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { displayNameOf, readGuestListPreview, readGuestStatus, rsvp } from './guests.ts'
import { IMAGE_CONTENT_TYPES } from './images.ts'
import type { ObjectStorage } from './object-storage.ts'
import { haveRsvpsClosed, type RsvpSettings, readRsvpSettings, saveRsvpOptions } from './rsvp-options.ts'
import { events, guests, users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Create, edit, publish, view and RSVP to Events, set their Covers, and show the Events of each Home tab. */
export function registerEventRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string, objectStorage: ObjectStorage, clock: () => Date): void {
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

    const { startsAt, endsAt, locationCoordinates, ...details } = parsed.data
    const [created] = await db.insert(events).values({
      ...details,
      ...toLocationColumns(locationCoordinates),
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

    const { title, startsAt, endsAt, timezone, locationText, locationCoordinates, description, titleFont, theme, effect } = parsed.data
    await db.update(events).set({
      title,
      startsAt: new Date(startsAt),
      endsAt: endsAt === undefined ? null : new Date(endsAt),
      timezone,
      locationText: locationText ?? null,
      ...toLocationColumns(locationCoordinates),
      description: description ?? null,
      titleFont,
      theme,
      effect,
    }).where(eq(events.id, event.id))
    return findEvent(db, event.id, user)
  })

  registerCoverRoutes(app, db, objectStorage, requireSignedInUser)

  app.get<{ Params: { id: string } }>('/events/:id', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    return event === undefined ? reply.code(404).send(EVENT_NOT_FOUND) : toEventPage(db, event, user, clock())
  })

  registerRsvpRoutes(app, db, clock, requireSignedInUser)

  app.get('/home/hosting', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    return { events: await selectHomeEvents(db, user, eq(events.hostId, user.id)) }
  })

  app.get('/home/next-up', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    return {
      events: await selectHomeEvents(db, user, and(
        eq(events.status, 'Published'),
        isNotPast,
        or(eq(events.hostId, user.id), isGuestOf(db, user, ['Going', 'Maybe'])),
      )),
    }
  })

  app.get('/home/invites', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    return { events: await selectHomeEvents(db, user, and(eq(events.status, 'Published'), isNotPast, isGuestOf(db, user, ['Invited']))) }
  })
}

/** Save an Event's RSVP Options and RSVP to it, enforcing its RSVP Deadline and whether Maybe is enabled. */
function registerRsvpRoutes(
  app: FastifyInstance,
  db: Database,
  clock: () => Date,
  requireSignedInUser: (authorization: string | undefined, reply: FastifyReply) => Promise<SessionUser | undefined>,
): void {
  app.put<{ Params: { id: string } }>('/events/:id/rsvp-options', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = rsvpOptionsRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    await saveRsvpOptions(db, event.id, parsed.data, clock())
    return toEventPage(db, event, user, clock())
  })

  app.post<{ Params: { id: string } }>('/events/:id/rsvp', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    const parsed = rsvpRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }
    const now = clock()
    const rsvpSettings = await readRsvpSettings(db, event.id)
    if (!acceptsRsvps(event, rsvpSettings, now)) {
      return reply.code(409).send({ error: 'rsvps_closed', message: 'This Event isn\'t accepting RSVPs' } satisfies ApiError)
    }
    if (parsed.data.guestStatus === 'Maybe' && !rsvpSettings.rsvpOptions.isMaybeEnabled) {
      return reply.code(409).send({ error: 'maybe_disabled', message: 'This Event offers only Going and Can\'t Go' } satisfies ApiError)
    }

    await rsvp(db, { eventId: event.id, userId: user.id, guestStatus: parsed.data.guestStatus })
    return toEventPage(db, event, user, now)
  })
}

/** Set an Event's Cover, from the library or an upload, and serve uploaded Covers. */
function registerCoverRoutes(
  app: FastifyInstance,
  db: Database,
  objectStorage: ObjectStorage,
  requireSignedInUser: (authorization: string | undefined, reply: FastifyReply) => Promise<SessionUser | undefined>,
): void {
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
  async function replaceCover(eventId: string, cover: { coverPosterId: string | null, coverUploadKey: string | null }, viewer: SessionUser): Promise<Event | undefined> {
    const [previous] = await db.select({ coverUploadKey: events.coverUploadKey }).from(events).where(eq(events.id, eventId))
    await db.update(events).set(cover).where(eq(events.id, eventId))
    if (previous?.coverUploadKey) await objectStorage.deleteObject(coverStorageKey(previous.coverUploadKey))
    return findEvent(db, eventId, viewer)
  }

  app.put<{ Params: { id: string } }>('/events/:id/cover', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply
    const event = await requireHostedEvent(request.params.id, user, reply)
    if (event === undefined) return reply

    const parsed = pickPosterRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }
    return replaceCover(event.id, { coverPosterId: parsed.data.posterId, coverUploadKey: null }, user)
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
    return replaceCover(event.id, { coverPosterId: null, coverUploadKey }, user)
  })

  app.get<{ Params: { key: string } }>('/covers/:key', async (request, reply) => {
    const key = z.uuid().safeParse(request.params.key)
    const image = key.success ? await objectStorage.readObject(coverStorageKey(key.data)) : undefined
    if (image === undefined) return reply.code(404).send({ error: 'cover_not_found', message: 'This Cover does not exist' } satisfies ApiError)
    return reply.type(image.contentType).header('cache-control', 'public, max-age=31536000, immutable').send(Buffer.from(image.body))
  })
}

/** How long an Event with no end is taken to last before it is Past. */
const DEFAULT_EVENT_HOURS = 6

/** Whether `event` is Past at `now`: its end (or start + 6h if it has none) has passed. */
function isPast(event: Event, now: Date): boolean {
  const end = event.endsAt === null
    ? new Date(new Date(event.startsAt).getTime() + DEFAULT_EVENT_HOURS * 60 * 60 * 1000)
    : new Date(event.endsAt)
  return end <= now
}

/** Only Published, non-Past Events whose RSVP Deadline has not passed accept RSVPs. */
const acceptsRsvps = (event: Event, rsvpSettings: RsvpSettings, now: Date): boolean =>
  event.status === 'Published' && !isPast(event, now) && !haveRsvpsClosed(rsvpSettings, now)

/** The SQL twin of `!isPast(event, now())`. */
const isNotPast = gt(sql`coalesce(${events.endsAt}, ${events.startsAt} + make_interval(hours => ${DEFAULT_EVENT_HOURS}))`, sql`now()`)

/** Whether `user` is a Guest of the Event in one of `statuses`. */
const isGuestOf = (db: Database, user: SessionUser, statuses: GuestStatus[]) => exists(
  db.select({ id: guests.id }).from(guests)
    .where(and(eq(guests.eventId, events.id), eq(guests.userId, user.id), inArray(guests.status, statuses))),
)

const selectHomeEvents = (db: Database, viewer: SessionUser, where: SQL | undefined) =>
  selectEvents(db).where(where).orderBy(asc(events.startsAt), asc(events.createdAt)).then((rows) => rows.map((row) => toEvent(row, viewer)))

async function toEventPage(db: Database, event: Event, viewer: SessionUser, now: Date): Promise<EventPage> {
  const rsvpSettings = await readRsvpSettings(db, event.id)
  return {
    ...event,
    link: eventLink(event.id),
    acceptsRsvps: acceptsRsvps(event, rsvpSettings, now),
    rsvpOptions: rsvpSettings.rsvpOptions,
    viewerGuestStatus: await readGuestStatus(db, event.id, viewer.id),
    guestListPreview: await readGuestListPreview(db, event.id),
  }
}

/** Uploaded Covers live under their own prefix in object storage, keyed by a random id per upload. */
const coverStorageKey = (coverUploadKey: string) => `covers/${coverUploadKey}`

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
    locationCoordinates: event.locationLatitude === null || event.locationLongitude === null
      ? null
      : { latitude: event.locationLatitude, longitude: event.locationLongitude },
    description: event.description,
    titleFont: event.titleFont,
    theme: event.theme,
    effect: event.effect,
    host: { id: event.hostId, displayName: displayNameOf(hostEmail) },
    viewerRole: event.hostId === viewer.id ? 'Host' : null,
    cover: toCover(event),
  }
}

/** The coordinates of a picked Location Suggestion as the `events` columns hold them; none for a free-text location. */
const toLocationColumns = (coordinates: LocationCoordinates | undefined) => ({
  locationLatitude: coordinates?.latitude ?? null,
  locationLongitude: coordinates?.longitude ?? null,
})

function toCover({ coverPosterId, coverUploadKey }: typeof events.$inferSelect): Cover | null {
  if (coverUploadKey !== null) return { kind: 'Upload', url: `/covers/${coverUploadKey}` }
  // Only ids from the library are ever stored: `PUT /events/:id/cover` rejects every other.
  if (coverPosterId !== null) return { kind: 'Poster', posterId: coverPosterId as Extract<Cover, { kind: 'Poster' }>['posterId'] }
  return null
}
