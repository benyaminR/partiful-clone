import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { and, asc, desc, eq, exists, gt, inArray, ne, not, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import {
  APPROVAL_GUEST_STATUSES,
  createEventRequestSchema,
  eventLink,
  pickPosterRequestSchema,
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
import { readCustomFieldsAndSections, replaceCustomFieldsAndSections } from './custom-fields.ts'
import type { Database } from './database.ts'
import { decidePendingGuest, displayNameOf, readApprovalQueue, readGuestListPreview, readGuestStatus, rsvp } from './guests.ts'
import { IMAGE_CONTENT_TYPES } from './images.ts'
import { notify } from './notifications.ts'
import type { ObjectStorage } from './object-storage.ts'
import { events, guests, users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Create, edit, publish, cancel, delete, view and RSVP to Events, set their Covers, and show the Events of each Home tab. */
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

    const createdId = await insertEvent(db, user.id, parsed.data)
    return reply.code(201).send(await findEvent(db, createdId, user))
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

    await updateEvent(db, event.id, parsed.data)
    return findEvent(db, event.id, user)
  })

  app.get<{ Params: { id: string } }>('/events/:id', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    return event === undefined ? reply.code(404).send(EVENT_NOT_FOUND) : toEventPage(db, event, user)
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
    if (!acceptsRsvps(event, new Date())) {
      return reply.code(409).send({ error: 'rsvps_closed', message: 'This Event isn\'t accepting RSVPs' } satisfies ApiError)
    }

    // One transaction holding the Guest's row, so a Host's decision can't land between reading their Guest Status and changing it.
    const isDeclined = await db.transaction(async (tx) => {
      const previousGuestStatus = await readGuestStatus(tx, event.id, user.id, { lock: true })
      if (previousGuestStatus === 'Declined') return true
      // Hosts, and Guests a Host already approved as Going or Maybe, need no approval.
      const needsApproval = event.requiresGuestApproval && event.viewerRole === null && isApprovalGuestStatus(parsed.data.guestStatus)
        && !(previousGuestStatus !== null && isApprovalGuestStatus(previousGuestStatus))
      if (!needsApproval) {
        await rsvp(tx, { eventId: event.id, userId: user.id, guestStatus: parsed.data.guestStatus })
        return false
      }
      await rsvp(tx, { eventId: event.id, userId: user.id, guestStatus: 'Pending', rsvpGuestStatus: parsed.data.guestStatus })
      if (previousGuestStatus !== 'Pending') {
        await notify(tx, [event.host.id], { kind: 'Approval request', eventId: event.id, text: `${displayNameOf(user.email)} asked to join ${event.title}` })
      }
      return false
    })
    if (isDeclined) return reply.code(409).send({ error: 'declined', message: 'The Host declined your RSVP' } satisfies ApiError)
    return toEventPage(db, event, user)
  })

  registerCancelAndDeleteRoutes(app, db, objectStorage, requireSignedInUser)
  registerGuestApprovalRoutes(app, db, requireSignedInUser)
  registerCoverRoutes(app, db, objectStorage, requireSignedInUser)
  registerHomeRoutes(app, db, requireSignedInUser)
}

/** Answers 401 and gives `undefined` unless the request is from a signed-in User. */
type RequireSignedInUser = (authorization: string | undefined, reply: FastifyReply) => Promise<SessionUser | undefined>

/** Cancel an Event, notifying its Guests, or delete it. */
function registerCancelAndDeleteRoutes(app: FastifyInstance, db: Database, objectStorage: ObjectStorage, requireSignedInUser: RequireSignedInUser): void {
  app.post<{ Params: { id: string } }>('/events/:id/cancel', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    // One transaction, so a Cancelled Event always comes with every Guest's Notification.
    const wasCancelled = await db.transaction(async (tx) => {
      const cancelled = await tx.update(events).set({ status: 'Cancelled' })
        .where(and(eq(events.id, event.id), eq(events.status, 'Published')))
        .returning({ id: events.id })
      if (cancelled.length === 0) return false
      const notified = await tx.select({ userId: guests.userId }).from(guests)
        .where(and(eq(guests.eventId, event.id), ne(guests.userId, user.id)))
      await notify(tx, notified.map(({ userId }) => userId), { kind: 'Event cancellation', eventId: event.id, text: `${event.title} was cancelled` })
      return true
    })
    if (!wasCancelled) {
      return reply.code(409).send({ error: 'not_published', message: 'Only a Published Event can be cancelled' } satisfies ApiError)
    }
    return findEvent(db, event.id, user)
  })

  app.delete<{ Params: { id: string } }>('/events/:id', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    // Deleting is the one host power Cohosts lack (SPEC 2.3).
    if (event.viewerRole !== 'Host') {
      return reply.code(403).send({ error: 'not_the_host', message: 'Only the Event\'s Host can delete it' } satisfies ApiError)
    }

    // Guests and every other row that references the Event go with it (`on delete cascade`).
    const [deleted] = await db.delete(events).where(eq(events.id, event.id)).returning({ coverUploadKey: events.coverUploadKey })
    if (deleted?.coverUploadKey) await objectStorage.deleteObject(coverStorageKey(deleted.coverUploadKey))
    return reply.code(204).send()
  })
}

/** The Approval Queue of an Event that requires Guest Approval, and its Hosts' decisions on Pending Guests. */
function registerGuestApprovalRoutes(app: FastifyInstance, db: Database, requireSignedInUser: RequireSignedInUser): void {
  app.get<{ Params: { id: string } }>('/events/:id/approval-queue', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    return readApprovalQueue(db, event.id)
  })

  for (const decision of ['approve', 'decline'] as const) {
    app.post<{ Params: { id: string, guestId: string } }>(`/events/:id/guests/:guestId/${decision}`, async (request, reply) => {
      const user = await requireSignedInUser(request.headers.authorization, reply)
      if (user === undefined) return reply

      const event = await findVisibleEvent(db, request.params.id, user)
      if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
      if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)
      const guestId = request.params.guestId
      const guestStatus = UUID.test(guestId) ? await readGuestStatus(db, event.id, guestId) : null
      if (guestStatus === null) return reply.code(404).send({ error: 'guest_not_found', message: 'This Guest does not exist' } satisfies ApiError)

      // One transaction, so a Host's decision always comes with the Guest's Notification.
      const isDecided = await db.transaction(async (tx) => {
        if (!await decidePendingGuest(tx, event.id, guestId, decision)) return false
        const outcome = decision === 'approve' ? 'approved' : 'declined'
        await notify(tx, [guestId], { kind: 'Approval decision', eventId: event.id, text: `Your RSVP to ${event.title} was ${outcome}` })
        return true
      })
      if (!isDecided) return reply.code(409).send({ error: 'not_pending', message: 'This Guest isn\'t waiting for approval' } satisfies ApiError)
      return readApprovalQueue(db, event.id)
    })
  }
}

/** Set an Event's Cover to a Poster or an uploaded image, and serve uploaded Covers. */
function registerCoverRoutes(app: FastifyInstance, db: Database, objectStorage: ObjectStorage, requireSignedInUser: RequireSignedInUser): void {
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
    const event = await requireHostedEvent(db, request.params.id, user, reply)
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
    const event = await requireHostedEvent(db, request.params.id, user, reply)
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

/** The Events of each Home tab. */
function registerHomeRoutes(app: FastifyInstance, db: Database, requireSignedInUser: RequireSignedInUser): void {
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

  app.get('/home/past', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const past = await selectEvents(db)
      .where(and(eq(events.status, 'Published'), not(isNotPast), or(eq(events.hostId, user.id), isGuestOf(db, user, ['Going']))))
      .orderBy(desc(events.startsAt), desc(events.createdAt))
    return { events: past.map((row) => toEvent(row, user)) }
  })
}

type EventRequest = z.output<typeof createEventRequestSchema>

/** Creates a Draft Event hosted by `hostId` with its custom fields and sections, and returns its id. */
async function insertEvent(db: Database, hostId: string, { startsAt, endsAt, locationCoordinates, customFields, sections, ...details }: EventRequest): Promise<string> {
  return db.transaction(async (tx) => {
    const [created] = await tx.insert(events).values({
      ...details,
      ...toLocationColumns(locationCoordinates),
      hostId,
      startsAt: new Date(startsAt),
      endsAt: endsAt === undefined ? undefined : new Date(endsAt),
    }).returning({ id: events.id })
    await replaceCustomFieldsAndSections(tx, created!.id, { customFields, sections })
    return created!.id
  })
}

/** Replaces the Event's details, custom fields and sections with `request`'s. */
async function updateEvent(db: Database, eventId: string, request: EventRequest): Promise<void> {
  const { title, startsAt, endsAt, timezone, locationText, locationCoordinates, description, titleFont, theme, effect, customFields, sections, requiresGuestApproval } = request
  await db.transaction(async (tx) => {
    await tx.update(events).set({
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
      requiresGuestApproval,
    }).where(eq(events.id, eventId))
    await replaceCustomFieldsAndSections(tx, eventId, { customFields, sections })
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

/** Only Published, non-Past Events accept RSVPs. */
const acceptsRsvps = (event: Event, now: Date): boolean => event.status === 'Published' && !isPast(event, now)

/** Whether an RSVP of `guestStatus` waits for a Host's approval on an Event that requires Guest Approval. */
const isApprovalGuestStatus = (guestStatus: GuestStatus): guestStatus is (typeof APPROVAL_GUEST_STATUSES)[number] =>
  (APPROVAL_GUEST_STATUSES as readonly GuestStatus[]).includes(guestStatus)

/** The SQL twin of `!isPast(event, now())`. */
const isNotPast = gt(sql`coalesce(${events.endsAt}, ${events.startsAt} + make_interval(hours => ${DEFAULT_EVENT_HOURS}))`, sql`now()`)

/** Whether `user` is a Guest of the Event in one of `statuses`. */
const isGuestOf = (db: Database, user: SessionUser, statuses: GuestStatus[]) => exists(
  db.select({ id: guests.id }).from(guests)
    .where(and(eq(guests.eventId, events.id), eq(guests.userId, user.id), inArray(guests.status, statuses))),
)

const selectHomeEvents = (db: Database, viewer: SessionUser, where: SQL | undefined) =>
  selectEvents(db).where(where).orderBy(asc(events.startsAt), asc(events.createdAt)).then((rows) => rows.map((row) => toEvent(row, viewer)))

async function toEventPage(db: Database, event: Event, viewer: SessionUser): Promise<EventPage> {
  return {
    ...event,
    link: eventLink(event.id),
    acceptsRsvps: acceptsRsvps(event, new Date()),
    viewerGuestStatus: await readGuestStatus(db, event.id, viewer.id),
    guestListPreview: await readGuestListPreview(db, event.id),
    ...await readCustomFieldsAndSections(db, event.id),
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

/** The Event `id` if `user` hosts it, or `undefined` after answering 404. */
async function requireHostedEvent(db: Database, id: string, user: SessionUser, reply: FastifyReply): Promise<Event | undefined> {
  const event = await findVisibleEvent(db, id, user)
  if (event === undefined || event.host.id !== user.id) {
    await reply.code(404).send(EVENT_NOT_FOUND)
    return undefined
  }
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
    requiresGuestApproval: event.requiresGuestApproval,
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
