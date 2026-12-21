import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply } from 'fastify'
import { and, asc, desc, eq, exists, gt, inArray, ne, not, or, sql, type SQL } from 'drizzle-orm'
import { z } from 'zod'
import {
  addCohostRequestSchema,
  autoRemindersRequestSchema,
  chipInRequestSchema,
  cohostLinkRequestSchema,
  createEventRequestSchema,
  datePollRequestSchema,
  datePollVotesRequestSchema,
  datePollWinnerRequestSchema,
  displayAndPrivacyRequestSchema,
  eventLink,
  linkedCommunityRequestSchema,
  muteRequestSchema,
  paidFlagRequestSchema,
  pickGifCoverRequestSchema,
  pickPosterRequestSchema,
  giphyGifUrl,
  questionnaireRequestSchema,
  rsvpOptionsRequestSchema,
  rsvpRequestSchema,
  ticketCheckoutRequestSchema,
  ticketTiersRequestSchema,
  updateEventRequestSchema,
  type Answer,
  type ApiError,
  type LinkedEvents,
  type Cover,
  type Event,
  type EventPage,
  type GuestStatus,
  type LocationCoordinates,
  type SessionUser,
  type UpcomingPublicEvents,
} from '@partiful-clone/shared'
import { commentPhotoStorageKey, postEventChange, readCommentPhotoIds } from './activity-feed.ts'
import { isBlocked } from './blocks.ts'
import { readAutoReminders, saveAutoReminders } from './auto-reminders.ts'
import { readChipIn, readPaidGuests, saveChipIn, setPaidFlag } from './chip-in.ts'
import { cloneEvent } from './clone.ts'
import { findCommunity, linkEvent, managesCommunityMembers, readCommunityRole, readLinkedCommunity, visibleLinkedEvents } from './communities.ts'
import { addCohost, findEventOfCohostLink, joinAsCohost, readManageHosts, removeCohost, setCohostLink } from './cohosts.ts'
import { readCustomFieldsAndSections, replaceCustomFieldsAndSections } from './custom-fields.ts'
import type { Database } from './database.ts'
import { isEventDateTbd, pickDatePollWinner, readDatePoll, removeDatePoll, saveDatePoll, saveDatePollVotes, type VoteOutcome } from './date-poll.ts'
import {
  countSpotsLeft, countSpotsTaken, decidePendingGuest, displayNameOf, guestStatusesShownTo, lockEvent, promoteWaitlist, readApprovalQueue, readGuest, readGuestList,
  readGuestListPreview, rsvp, type RsvpOutcome,
} from './guests.ts'
import { isFollowing } from './follows.ts'
import { coverStorageKey, IMAGE_CONTENT_TYPES } from './images.ts'
import { isInterested, starInterested, unstarInterested } from './interested.ts'
import { canInviteMutuals } from './mutuals.ts'
import { hasMuted, notify, setMute } from './notifications.ts'
import type { ObjectStorage } from './object-storage.ts'
import { hasPersonalReminder, removePersonalReminder, setPersonalReminder } from './personal-reminders.ts'
import { photoStorageKey } from './photo-album.ts'
import { checkAnswers, readQuestionnaire, readQuestionnaireResponses, readViewerAnswers, saveQuestionnaire, toQuestionnaireCsv } from './questionnaire.ts'
import { haveRsvpsClosed, type RsvpSettings, readRsvpSettings, saveRsvpOptions } from './rsvp-options.ts'
import { eventCohosts, events, eventViews, follows, guests, interests, photos, users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'
import { type CheckoutOutcome, checkOutTickets, countTicketsOf, readTicketTiers, type SaveTicketTiersOutcome, saveTicketTiers } from './tickets.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Create, edit, publish, cancel, delete, view and RSVP to Events, set their Covers, and show the Events of each Home tab. */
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

    const createdId = await insertEvent(db, user.id, parsed.data)
    return reply.code(201).send(await findEvent(db, createdId, user))
  })

  app.post<{ Params: { id: string } }>('/events/:id/publish', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined || event.viewerRole === null) return reply.code(404).send(EVENT_NOT_FOUND)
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

    const spotsTaken = await updateEvent(db, event.id, user.id, parsed.data)
    if (spotsTaken !== null) {
      return reply.code(409).send({
        error: 'capacity_below_going',
        message: `Capacity can't be below the ${spotsTaken} spots Going Guests and their Plus Ones already take`,
      } satisfies ApiError)
    }
    return findEvent(db, event.id, user)
  })

  app.get<{ Params: { id: string } }>('/events/:id', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)

    await recordView(db, event.id, user.id)
    return toEventPage(db, event, user, clock())
  })

  app.get<{ Params: { id: string } }>('/events/:id/guests', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    return event === undefined ? reply.code(404).send(EVENT_NOT_FOUND) : readGuestList(db, event.id, guestStatusesShownTo(event))
  })

  app.post<{ Params: { id: string } }>('/events/:id/clone', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const cloneId = await cloneEvent(db, objectStorage, event.id, user.id)
    return reply.code(201).send(await findEvent(db, cloneId, user))
  })

  app.put<{ Params: { id: string } }>('/events/:id/mute', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    const parsed = muteRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }
    // Only those the Event notifies can mute it: its Host, Cohosts and Guests.
    if (event.viewerRole === null && await readGuest(db, event.id, user.id) === null) {
      return reply.code(409).send({ error: 'not_a_guest', message: 'RSVP to this Event first' } satisfies ApiError)
    }

    await setMute(db, event.id, user.id, parsed.data.isMuted)
    return toEventPage(db, event, user, clock())
  })

  registerRsvpRoutes(app, db, clock, requireSignedInUser)
  registerChipInRoutes(app, db, clock, requireSignedInUser)
  registerQuestionnaireRoutes(app, db, clock, requireSignedInUser)
  registerTicketRoutes(app, db, clock, requireSignedInUser)
  registerAutoReminderRoutes(app, db, requireSignedInUser)
  registerDatePollRoutes(app, db, clock, requireSignedInUser)

  registerCancelAndDeleteRoutes(app, db, objectStorage, requireSignedInUser)
  registerGuestApprovalRoutes(app, db, requireSignedInUser)
  registerCohostRoutes(app, db, requireSignedInUser)
  registerCoverRoutes(app, db, objectStorage, requireSignedInUser)
  registerHomeRoutes(app, db, requireSignedInUser)
  registerInterestedRoutes(app, db, clock, requireSignedInUser)
  registerPersonalReminderRoutes(app, db, clock, requireSignedInUser)
  registerUpcomingPublicEventRoutes(app, db, requireSignedInUser)
}

/** Why an RSVP with more Plus Ones than the Event's Plus One limit was rejected. */
const tooManyPlusOnesMessage = (plusOneLimit: number): string =>
  plusOneLimit === 0 ? 'This Event allows no Plus Ones' : `You can bring up to ${plusOneLimit} Plus ${plusOneLimit === 1 ? 'One' : 'Ones'}`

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

    // Guests and every other row that references the Event go with it (`on delete cascade`); the images are deleted after.
    const albumPhotos = await db.select({ storageKey: photos.storageKey }).from(photos).where(eq(photos.eventId, event.id))
    const commentPhotoIds = await readCommentPhotoIds(db, event.id)
    const [deleted] = await db.delete(events).where(eq(events.id, event.id)).returning({ coverUploadKey: events.coverUploadKey })
    if (deleted?.coverUploadKey) await objectStorage.deleteObject(coverStorageKey(deleted.coverUploadKey))
    for (const { storageKey } of albumPhotos) await objectStorage.deleteObject(photoStorageKey(storageKey))
    for (const id of commentPhotoIds) await objectStorage.deleteObject(commentPhotoStorageKey(id))
    return reply.code(204).send()
  })
}

/** Manage Hosts: list an Event's Host and Cohosts, add Cohosts and remove them. */
function registerCohostRoutes(app: FastifyInstance, db: Database, requireSignedInUser: RequireSignedInUser): void {
  /** The Event `id` if `user` is its Host or a Cohost, or `undefined` after answering 404 or 403. */
  async function requireHostRole(id: string, user: SessionUser, reply: FastifyReply): Promise<Event | undefined> {
    const event = await findVisibleEvent(db, id, user)
    if (event === undefined) await reply.code(404).send(EVENT_NOT_FOUND)
    else if (event.viewerRole === null) await reply.code(403).send(NOT_A_HOST)
    else return event
    return undefined
  }

  app.get<{ Params: { id: string } }>('/events/:id/hosts', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply
    const event = await requireHostRole(request.params.id, user, reply)
    if (event === undefined) return reply

    return readManageHosts(db, event.id)
  })

  app.post<{ Params: { id: string } }>('/events/:id/cohosts', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply
    const event = await requireHostRole(request.params.id, user, reply)
    if (event === undefined) return reply

    const parsed = addCohostRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    if (parsed.data.userId === event.host.id) {
      return reply.code(409).send({ error: 'already_the_host', message: 'The Host already has every host power' } satisfies ApiError)
    }
    if (await readGuest(db, event.id, parsed.data.userId) === null) {
      return reply.code(409).send({ error: 'not_a_guest', message: 'Only a Guest of the Event can become a Cohost' } satisfies ApiError)
    }

    await addCohost(db, event.id, parsed.data.userId, { addedBy: user, eventTitle: event.title })
    return readManageHosts(db, event.id)
  })

  app.delete<{ Params: { id: string, userId: string } }>('/events/:id/cohosts/:userId', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply
    const event = await requireHostRole(request.params.id, user, reply)
    if (event === undefined) return reply

    // Nobody, not even the Host, can remove the Host (SPEC 2.3).
    if (request.params.userId === event.host.id) {
      return reply.code(403).send({ error: 'cannot_remove_host', message: 'Nobody can remove the Event\'s Host' } satisfies ApiError)
    }
    if (!UUID.test(request.params.userId) || !await removeCohost(db, event.id, request.params.userId)) {
      return reply.code(404).send({ error: 'not_a_cohost', message: 'This User is not a Cohost of the Event' } satisfies ApiError)
    }
    return readManageHosts(db, event.id)
  })

  app.put<{ Params: { id: string } }>('/events/:id/cohost-link', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply
    const event = await requireHostRole(request.params.id, user, reply)
    if (event === undefined) return reply

    const parsed = cohostLinkRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    await setCohostLink(db, event.id, parsed.data.isEnabled)
    return readManageHosts(db, event.id)
  })

  // Opening a Cohost Link grants Cohost to whoever opens it, once per User; the Host stays the Host.
  app.post<{ Params: { token: string } }>('/cohost-links/:token/open', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const eventId = await findEventOfCohostLink(db, request.params.token)
    if (eventId === undefined) {
      return reply.code(404).send({ error: 'cohost_link_not_found', message: 'This Cohost Link no longer works' } satisfies ApiError)
    }
    const event = await findEvent(db, eventId, user)
    if (event?.viewerRole === null) await joinAsCohost(db, eventId, user.id)
    return findEvent(db, eventId, user)
  })
}

/** Save an Event's RSVP Options and RSVP to it, enforcing its RSVP Deadline and whether Maybe is enabled. */
function registerRsvpRoutes(
  app: FastifyInstance,
  db: Database,
  clock: () => Date,
  requireSignedInUser: RequireSignedInUser,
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

  app.put<{ Params: { id: string } }>('/events/:id/display-and-privacy', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = displayAndPrivacyRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    await db.update(events).set(parsed.data).where(eq(events.id, event.id))
    return toEventPage(db, (await findEvent(db, event.id, user))!, user, clock())
  })

  // Only a Host or Cohost who is also the Community's Owner or an Admin links the Event to it; any Host or Cohost unlinks it.
  app.put<{ Params: { id: string } }>('/events/:id/linked-community', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = linkedCommunityRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }
    const { communityId } = parsed.data
    if (communityId !== null) {
      if (await findCommunity(db, communityId) === undefined) return reply.code(404).send(COMMUNITY_NOT_FOUND)
      if (!managesCommunityMembers(await readCommunityRole(db, communityId, user.id))) return reply.code(403).send(NOT_A_COMMUNITY_ADMIN)
    }

    await linkEvent(db, event.id, communityId)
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
    const refusal = refuseRsvp(event, rsvpSettings, parsed.data.guestStatus, now)
    if (refusal !== undefined) return reply.code(409).send(refusal)

    const { answers: sentAnswers, ...choice } = parsed.data
    const answering = await readRsvpAnswers(db, event.id, choice.guestStatus, sentAnswers)
    if (answering.kind === 'Refused') return reply.code(400).send(answering.error)

    const outcome = await rsvp(db, { eventId: event.id, userId: user.id, guestName: displayNameOf(user.email), isHost: event.viewerRole !== null, ...choice, answers: answering.answers })
    if (outcome.kind !== 'Recorded') {
      const { statusCode, error } = rsvpRefusal(outcome)
      return reply.code(statusCode).send(error)
    }
    // Read the Event again: the Guest Status just set decides whether its address is hidden.
    return toEventPage(db, (await findEvent(db, event.id, user))!, user, now)
  })
}

/**
 * The answers an RSVP records. Going and Maybe answer the Questionnaire while it is on, every required question
 * and only the Event's questions; Can't Go keeps whatever the Guest answered before.
 */
async function readRsvpAnswers(db: Database, eventId: string, guestStatus: GuestStatus, sentAnswers: Answer[] | undefined): Promise<
  { kind: 'Answered', answers: Answer[] | undefined } | { kind: 'Refused', error: ApiError }
> {
  const questionnaire = await readQuestionnaire(db, eventId)
  if (!questionnaire.isEnabled || guestStatus === 'Can\'t Go') return { kind: 'Answered', answers: undefined }
  const reading = checkAnswers(questionnaire.questions, sentAnswers ?? [])
  if (reading.kind === 'Incomplete') return { kind: 'Refused', error: QUESTIONNAIRE_INCOMPLETE }
  if (reading.kind === 'Unknown question') return { kind: 'Refused', error: { error: 'invalid_answer', message: 'Answer only this Event\'s questions' } }
  if (reading.kind === 'Not a choice') return { kind: 'Refused', error: { error: 'invalid_answer', message: 'Pick from the question\'s choices' } }
  return { kind: 'Answered', answers: reading.answers }
}

/** The reply to an RSVP that was not recorded. */
function rsvpRefusal(outcome: Exclude<RsvpOutcome, { kind: 'Recorded' }>): { statusCode: number, error: ApiError } {
  switch (outcome.kind) {
    case 'Declined': return { statusCode: 409, error: { error: 'declined', message: 'The Host declined your RSVP' } }
    case 'Too many Plus Ones': return { statusCode: 400, error: { error: 'too_many_plus_ones', message: tooManyPlusOnesMessage(outcome.plusOneLimit) } }
    case 'Event is full': return { statusCode: 409, error: { error: 'event_full', message: 'Event is full' } }
  }
}

/** Save an Event's Questionnaire, and show its Hosts the Guests' responses, or export them as CSV. */
function registerQuestionnaireRoutes(app: FastifyInstance, db: Database, clock: () => Date, requireSignedInUser: RequireSignedInUser): void {
  app.put<{ Params: { id: string } }>('/events/:id/questionnaire', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = questionnaireRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    await saveQuestionnaire(db, event.id, parsed.data)
    return toEventPage(db, event, user, clock())
  })

  app.get<{ Params: { id: string } }>('/events/:id/questionnaire-responses', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    return readQuestionnaireResponses(db, event.id)
  })

  app.get<{ Params: { id: string } }>('/events/:id/questionnaire-responses.csv', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    return reply.type('text/csv; charset=utf-8')
      .header('content-disposition', 'attachment; filename="questionnaire-responses.csv"')
      .send(toQuestionnaireCsv(await readQuestionnaireResponses(db, event.id)))
  })
}

/** Set an Event's Chip In, let its Guests set their Paid Flag, and show its Hosts who did. */
function registerChipInRoutes(app: FastifyInstance, db: Database, clock: () => Date, requireSignedInUser: RequireSignedInUser): void {
  app.put<{ Params: { id: string } }>('/events/:id/chip-in', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = chipInRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    await saveChipIn(db, event.id, parsed.data.chipIn)
    return toEventPage(db, event, user, clock())
  })

  app.put<{ Params: { id: string } }>('/events/:id/chip-in/paid', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    const parsed = paidFlagRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }
    if (await readChipIn(db, event.id) === null) {
      return reply.code(409).send({ error: 'no_chip_in', message: 'This Event has no Chip In' } satisfies ApiError)
    }
    if (await readGuest(db, event.id, user.id) === null) {
      return reply.code(409).send({ error: 'not_a_guest', message: 'RSVP to this Event first' } satisfies ApiError)
    }

    await setPaidFlag(db, event.id, user.id, parsed.data.hasPaid)
    return toEventPage(db, event, user, clock())
  })

  app.get<{ Params: { id: string } }>('/events/:id/chip-in/paid-guests', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    return readPaidGuests(db, event.id)
  })
}

/** Tickets: a Host's or Cohost's Ticket Tiers for the Event, and the mock checkout that issues Tickets and makes the buyer Going. */
function registerTicketRoutes(app: FastifyInstance, db: Database, clock: () => Date, requireSignedInUser: RequireSignedInUser): void {
  app.put<{ Params: { id: string } }>('/events/:id/ticket-tiers', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = ticketTiersRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    const refusal = refuseTicketTiers(await saveTicketTiers(db, event.id, parsed.data))
    if (refusal !== undefined) return reply.code(refusal === TICKET_TIER_NOT_FOUND ? 404 : 409).send(refusal)
    return toEventPage(db, event, user, clock())
  })

  app.post<{ Params: { id: string } }>('/events/:id/tickets', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    const parsed = ticketCheckoutRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }
    const now = clock()
    // A Ticket makes its buyer Going, so the Event must be taking RSVPs.
    if (!acceptsRsvps(event, await readRsvpSettings(db, event.id), now)) return reply.code(409).send(RSVPS_CLOSED)

    const refusal = refuseCheckout(await checkOutTickets(db, { eventId: event.id, userId: user.id, ...parsed.data }))
    if (refusal !== undefined) return reply.code(refusal === TICKET_TIER_NOT_FOUND ? 404 : 409).send(refusal)
    // Read the Event again: being Going decides whether its address is hidden.
    return toEventPage(db, (await findEvent(db, event.id, user))!, user, now)
  })
}

/** Why the Host's Ticket Tiers were not saved, or `undefined` when they were. */
function refuseTicketTiers(outcome: SaveTicketTiersOutcome): ApiError | undefined {
  switch (outcome.kind) {
    case 'Saved': return undefined
    case 'Ticket Tier not found': return TICKET_TIER_NOT_FOUND
    case 'Quantity below sold': return {
      error: 'quantity_below_sold',
      message: `${outcome.name} already sold ${outcome.ticketsSold} ${outcome.ticketsSold === 1 ? 'Ticket' : 'Tickets'}: its quantity can't be below that`,
    }
    case 'Ticket Tier has Tickets': return { error: 'ticket_tier_has_tickets', message: `${outcome.name} already sold Tickets, so it can't be removed` }
  }
}

/** Why the mock checkout issued no Tickets, or `undefined` when it issued them. */
function refuseCheckout(outcome: CheckoutOutcome): ApiError | undefined {
  switch (outcome.kind) {
    case 'Issued': return undefined
    case 'Ticket Tier not found': return TICKET_TIER_NOT_FOUND
    case 'Sold out': return { error: 'sold_out', message: 'This Ticket Tier is sold out' }
    case 'Not enough Tickets': {
      const left = outcome.ticketsLeft
      return { error: 'not_enough_tickets', message: `Only ${left} ${left === 1 ? 'Ticket' : 'Tickets'} left in this Ticket Tier` }
    }
    case 'Declined': return { error: 'declined', message: 'The Host declined your RSVP' }
    case 'Event is full': return { error: 'event_full', message: 'Event is full' }
  }
}

/** Show and set an Event's Auto-Reminders, which the scheduler sends. Hosts and Cohosts only. */
function registerAutoReminderRoutes(app: FastifyInstance, db: Database, requireSignedInUser: RequireSignedInUser): void {
  app.get<{ Params: { id: string } }>('/events/:id/auto-reminders', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    return readAutoReminders(db, event.id)
  })

  app.put<{ Params: { id: string } }>('/events/:id/auto-reminders', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = autoRemindersRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    await saveAutoReminders(db, event.id, parsed.data)
    return readAutoReminders(db, event.id)
  })
}

/**
 * An Event's Date Poll: its Hosts set the Date Poll Options (or remove them for a fixed date), whoever can see a Published Event votes on those that work for them,
 * and a Host picks the winner, which sets the Event's date and closes the Date Poll.
 */
function registerDatePollRoutes(app: FastifyInstance, db: Database, clock: () => Date, requireSignedInUser: RequireSignedInUser): void {
  app.put<{ Params: { id: string } }>('/events/:id/date-poll', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = datePollRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    const outcome = await saveDatePoll(db, event.id, parsed.data)
    if (outcome.kind === 'Winner picked') return reply.code(409).send(DATE_POLL_CLOSED)
    return toEventPage(db, (await findEvent(db, event.id, user))!, user, clock())
  })

  app.delete<{ Params: { id: string } }>('/events/:id/date-poll', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const outcome = await removeDatePoll(db, event.id)
    if (outcome.kind === 'Winner picked') return reply.code(409).send(DATE_POLL_CLOSED)
    return toEventPage(db, (await findEvent(db, event.id, user))!, user, clock())
  })

  app.post<{ Params: { id: string } }>('/events/:id/date-poll/winner', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = datePollWinnerRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    const outcome = await pickDatePollWinner(db, event, parsed.data.optionId, user.id)
    switch (outcome.kind) {
      case 'Date Poll Option not found': return reply.code(404).send(DATE_POLL_OPTION_NOT_FOUND)
      case 'Winner picked': return reply.code(409).send(DATE_POLL_CLOSED)
      case 'Picked': return toEventPage(db, (await findEvent(db, event.id, user))!, user, clock())
    }
  })

  app.put<{ Params: { id: string } }>('/events/:id/date-poll/votes', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    const parsed = datePollVotesRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }

    if (event.status !== 'Published') {
      return reply.code(409).send({ error: 'not_published', message: 'Guests vote once the Event is published' } satisfies ApiError)
    }

    return replyToVotes(await saveDatePollVotes(db, event.id, user.id, parsed.data.optionIds), event, user, reply)
  })

  /** The reply to a viewer's votes: the Event page once they are saved, or why they were refused. */
  async function replyToVotes(outcome: VoteOutcome, event: Event, user: SessionUser, reply: FastifyReply) {
    switch (outcome.kind) {
      case 'No Date Poll': return reply.code(409).send(NO_DATE_POLL)
      case 'Winner picked': return reply.code(409).send(DATE_POLL_CLOSED)
      case 'Date Poll Option not found': return reply.code(400).send(DATE_POLL_OPTION_NOT_FOUND)
      case 'Saved': return toEventPage(db, event, user, clock())
    }
  }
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
      const guest = UUID.test(guestId) ? await readGuest(db, event.id, guestId) : null
      if (guest === null) return reply.code(404).send({ error: 'guest_not_found', message: 'This Guest does not exist' } satisfies ApiError)

      const outcome = await decidePendingGuest(db, event.id, guestId, decision)
      if (outcome === 'Not pending') return reply.code(409).send({ error: 'not_pending', message: 'This Guest isn\'t waiting for approval' } satisfies ApiError)
      if (outcome === 'Event is full') return reply.code(409).send({ error: 'event_full', message: 'Event is full' } satisfies ApiError)
      return readApprovalQueue(db, event.id)
    })
  }
}

/** Set an Event's Cover to a Poster, an uploaded image or a GIF, and serve uploaded Covers. */
function registerCoverRoutes(app: FastifyInstance, db: Database, objectStorage: ObjectStorage, requireSignedInUser: RequireSignedInUser): void {
  /** Makes `cover` the Event's Cover, deleting the image of an earlier uploaded Cover. */
  async function replaceCover(
    eventId: string, cover: { coverPosterId: string | null, coverUploadKey: string | null, coverGifId: string | null }, viewer: SessionUser,
  ): Promise<Event | undefined> {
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
    return replaceCover(event.id, { coverPosterId: parsed.data.posterId, coverUploadKey: null, coverGifId: null }, user)
  })

  app.put<{ Params: { id: string } }>('/events/:id/cover/gif', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply
    const event = await requireHostedEvent(db, request.params.id, user, reply)
    if (event === undefined) return reply

    const parsed = pickGifCoverRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }
    return replaceCover(event.id, { coverPosterId: null, coverUploadKey: null, coverGifId: parsed.data.gifId }, user)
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
    return replaceCover(event.id, { coverPosterId: null, coverUploadKey, coverGifId: null }, user)
  })

  app.get<{ Params: { key: string } }>('/covers/:key', async (request, reply) => {
    const key = z.uuid().safeParse(request.params.key)
    const image = key.success ? await objectStorage.readObject(coverStorageKey(key.data)) : undefined
    if (image === undefined) return reply.code(404).send({ error: 'cover_not_found', message: 'This Cover does not exist' } satisfies ApiError)
    return reply.type(image.contentType).header('cache-control', 'public, max-age=31536000, immutable').send(Buffer.from(image.body))
  })
}

/** How many Events Home's Recently viewed row shows. */
const RECENTLY_VIEWED_LIMIT = 10

/** Note that `userId` just opened the Event's page. */
const recordView = (db: Database, eventId: string, userId: string) => db.insert(eventViews).values({ eventId, userId })
  .onConflictDoUpdate({ target: [eventViews.userId, eventViews.eventId], set: { viewedAt: sql`now()` } })

/** The Events of each Home tab, as the `where` of the tabs listing the upcoming ones. */
const homeTabFilters = (db: Database, user: SessionUser) => ({
  hosting: or(eq(events.hostId, user.id), isCohostOf(db, user)),
  nextUp: and(
    eq(events.status, 'Published'),
    isNotPast,
    or(eq(events.hostId, user.id), isCohostOf(db, user), isGuestOf(db, user, ['Going', 'Maybe'])),
  ),
  invites: and(eq(events.status, 'Published'), isNotPast, isGuestOf(db, user, ['Invited'])),
  following: and(
    eq(events.status, 'Published'),
    eq(events.visibility, 'Public'),
    isNotPast,
    exists(db.select({ followeeId: follows.followeeId }).from(follows)
      .where(and(eq(follows.followerId, user.id), eq(follows.followeeId, events.hostId)))),
  ),
  interested: and(
    eq(events.status, 'Published'),
    eq(events.visibility, 'Public'),
    isNotPast,
    exists(db.select({ eventId: interests.eventId }).from(interests)
      .where(and(eq(interests.userId, user.id), eq(interests.eventId, events.id)))),
  ),
})

/** The Events of each Home tab. */
function registerHomeRoutes(app: FastifyInstance, db: Database, requireSignedInUser: RequireSignedInUser): void {
  const registerTab = (name: string, filter: keyof ReturnType<typeof homeTabFilters>) => {
    app.get(`/home/${name}`, async (request, reply) => {
      const user = await requireSignedInUser(request.headers.authorization, reply)
      if (user === undefined) return reply

      return { events: await selectHomeEvents(db, user, homeTabFilters(db, user)[filter]) }
    })
  }
  registerTab('hosting', 'hosting')
  registerTab('next-up', 'nextUp')
  registerTab('invites', 'invites')
  registerTab('following', 'following')
  registerTab('interested', 'interested')

  app.get('/home/all', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const { hosting, nextUp, invites, following, interested } = homeTabFilters(db, user)
    return {
      events: await selectHomeEvents(db, user, or(and(hosting, isNotPast), nextUp, invites, following, interested)),
    }
  })

  app.get('/home/recently-viewed', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const views = await selectEvents(db, user)
      .innerJoin(eventViews, and(eq(eventViews.eventId, events.id), eq(eventViews.userId, user.id)))
      .where(and(eq(events.status, 'Published'), isNotPast))
      .orderBy(desc(eventViews.viewedAt))
      .limit(RECENTLY_VIEWED_LIMIT)
    return { events: views.map((row) => toEvent(row, user)) }
  })

  app.get('/home/past', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const past = await selectEvents(db, user)
      .where(and(eq(events.status, 'Published'), not(isNotPast), or(eq(events.hostId, user.id), isGuestOf(db, user, ['Going']))))
      .orderBy(desc(events.startsAt), desc(events.createdAt))
    return { events: past.map((row) => toEvent(row, user)) }
  })
}

/** Star a Public Event Interested, or take the star off. Never a Guest Status: it does not make the User a Guest. */
function registerInterestedRoutes(app: FastifyInstance, db: Database, clock: () => Date, requireSignedInUser: RequireSignedInUser): void {
  app.put<{ Params: { id: string } }>('/events/:id/interested', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (!isPublishedPublic(event)) {
      return reply.code(409).send({ error: 'not_public', message: 'Only a Published Public Event can be starred Interested' } satisfies ApiError)
    }

    await starInterested(db, event.id, user.id)
    return toEventPage(db, event, user, clock())
  })

  app.delete<{ Params: { id: string } }>('/events/:id/interested', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)

    await unstarInterested(db, event.id, user.id)
    return toEventPage(db, event, user, clock())
  })
}

/** Set a Personal Reminder (Remind me) on a Public Event, or remove it. */
function registerPersonalReminderRoutes(app: FastifyInstance, db: Database, clock: () => Date, requireSignedInUser: RequireSignedInUser): void {
  app.put<{ Params: { id: string } }>('/events/:id/personal-reminder', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (!isPublishedPublic(event)) {
      return reply.code(409).send({ error: 'not_public', message: 'Only a Published Public Event can remind you' } satisfies ApiError)
    }
    if (new Date(event.startsAt) <= clock()) {
      return reply.code(409).send({ error: 'event_started', message: 'This Event has already started' } satisfies ApiError)
    }

    await setPersonalReminder(db, event.id, user.id)
    return toEventPage(db, event, user, clock())
  })

  app.delete<{ Params: { id: string } }>('/events/:id/personal-reminder', async (request, reply) => {
    const user = await requireSignedInUser(request.headers.authorization, reply)
    if (user === undefined) return reply

    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)

    await removePersonalReminder(db, event.id, user.id)
    return toEventPage(db, event, user, clock())
  })
}

const isPublishedPublic = (event: Event): boolean => event.status === 'Published' && event.visibility === 'Public'

/** The upcoming Public Events a User hosts, shown on their profile. */
function registerUpcomingPublicEventRoutes(app: FastifyInstance, db: Database, requireSignedInUser: RequireSignedInUser): void {
  app.get<{ Params: { id: string } }>('/users/:id/events', async (request, reply) => {
    const viewer = await requireSignedInUser(request.headers.authorization, reply)
    if (viewer === undefined) return reply

    const [host] = UUID.test(request.params.id) ? await db.select({ id: users.id }).from(users).where(eq(users.id, request.params.id)) : []
    // A User who Blocks the viewer has no profile for them, so no upcoming Public Events either.
    if (host === undefined || await isBlocked(db, host.id, viewer.id)) {
      return reply.code(404).send({ error: 'user_not_found', message: 'This User does not exist' } satisfies ApiError)
    }
    return {
      events: await selectHomeEvents(db, viewer, and(eq(events.hostId, host.id), eq(events.status, 'Published'), eq(events.visibility, 'Public'), isNotPast)),
    } satisfies UpcomingPublicEvents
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

/**
 * Replaces the Event's details, custom fields and sections with `request`'s, posting an Event Change Post by `editorId`
 * if that changes a Published Event's date, time or location. Returns `null`, or, without saving, the spots Going Guests
 * and their Plus Ones take when the new Capacity is below them.
 */
async function updateEvent(db: Database, eventId: string, editorId: string, request: EventRequest): Promise<number | null> {
  const { title, startsAt, endsAt, timezone, locationText, locationCoordinates, locationCity, description, titleFont, theme, effect, capacity, waitlistEnabled, plusOneLimit, customFields, sections, requiresGuestApproval } = request
  return db.transaction(async (tx) => {
    await lockEvent(tx, eventId)
    // Going Guests are never moved to the Waitlist, so Capacity can't drop below the spots they already take.
    const spotsTaken = await countSpotsTaken(tx, eventId)
    if (capacity !== null && capacity < spotsTaken) return spotsTaken
    const [before] = await tx.select().from(events).where(eq(events.id, eventId))
    const [edited] = await tx.update(events).set({
      title,
      startsAt: new Date(startsAt),
      endsAt: endsAt === undefined ? null : new Date(endsAt),
      timezone,
      locationText: locationText ?? null,
      ...toLocationColumns(locationCoordinates),
      locationCity: locationCity ?? null,
      description: description ?? null,
      titleFont,
      theme,
      effect,
      capacity,
      waitlistEnabled,
      plusOneLimit,
      requiresGuestApproval,
    }).where(eq(events.id, eventId)).returning()
    await replaceCustomFieldsAndSections(tx, eventId, { customFields, sections })
    await postEventChange(tx, { eventId, authorId: editorId, before: before!, after: edited! })
    // A raised (or Unlimited) Capacity frees spots for the Waitlist.
    await promoteWaitlist(tx, edited!)
    return null
  })
}

/**
 * The Community's Linked Events `viewer` may see in its Events tab, never a Draft: every one for a Community Member,
 * only the Public ones for anyone else. Upcoming soonest first, Past most recent first.
 */
export async function readLinkedEvents(db: Database, communityId: string, viewer: SessionUser, now: Date): Promise<LinkedEvents> {
  const isCommunityMember = await readCommunityRole(db, communityId, viewer.id) !== undefined
  const linked = await selectHomeEvents(db, viewer, visibleLinkedEvents(communityId, isCommunityMember))
  return {
    upcoming: linked.filter((event) => !isPast(event, now)),
    past: linked.filter((event) => isPast(event, now)).reverse(),
  }
}

/** How long an Event with no end is taken to last before it is Past. */
export const DEFAULT_EVENT_HOURS = 6

/** Whether `event` is Past at `now`: its end (or start + 6h if it has none) has passed. */
export function isPast(event: Pick<Event, 'startsAt' | 'endsAt'>, now: Date): boolean {
  const end = event.endsAt === null
    ? new Date(new Date(event.startsAt).getTime() + DEFAULT_EVENT_HOURS * 60 * 60 * 1000)
    : new Date(event.endsAt)
  return end <= now
}

/** Only Published, non-Past Events whose RSVP Deadline has not passed accept RSVPs. */
const acceptsRsvps = (event: Event, rsvpSettings: RsvpSettings, now: Date): boolean =>
  event.status === 'Published' && !isPast(event, now) && !haveRsvpsClosed(rsvpSettings, now)

/** Why `event` refuses an RSVP of `guestStatus` at `now`, or `undefined` when it takes it. */
function refuseRsvp(event: Event, rsvpSettings: RsvpSettings, guestStatus: GuestStatus, now: Date): ApiError | undefined {
  if (!acceptsRsvps(event, rsvpSettings, now)) return RSVPS_CLOSED
  if (guestStatus === 'Maybe' && !rsvpSettings.rsvpOptions.isMaybeEnabled) {
    return { error: 'maybe_disabled', message: 'This Event offers only Going and Can\'t Go' }
  }
  return undefined
}

const RSVPS_CLOSED: ApiError = { error: 'rsvps_closed', message: 'This Event isn\'t accepting RSVPs' }

/** The SQL twin of `!isPast(event, now())`. */
export const isNotPast = gt(sql`coalesce(${events.endsAt}, ${events.startsAt} + make_interval(hours => ${DEFAULT_EVENT_HOURS}))`, sql`now()`)

/** Whether `user` is a Guest of the Event in one of `statuses`. */
const isGuestOf = (db: Database, user: SessionUser, statuses: GuestStatus[]) => exists(
  db.select({ id: guests.id }).from(guests)
    .where(and(eq(guests.eventId, events.id), eq(guests.userId, user.id), inArray(guests.status, statuses))),
)

export const selectHomeEvents = (db: Database, viewer: SessionUser, where: SQL | undefined) =>
  selectEvents(db, viewer).where(where).orderBy(asc(events.startsAt), asc(events.createdAt)).then((rows) => rows.map((row) => toEvent(row, viewer)))

async function toEventPage(db: Database, event: Event, viewer: SessionUser, now: Date): Promise<EventPage> {
  const rsvpSettings = await readRsvpSettings(db, event.id)
  const guest = await readGuest(db, event.id, viewer.id)
  return {
    ...event,
    link: eventLink(event.id),
    acceptsRsvps: acceptsRsvps(event, rsvpSettings, now),
    rsvpOptions: rsvpSettings.rsvpOptions,
    viewerGuestStatus: guest?.status ?? null,
    viewerPlusOnes: guest?.plusOnes ?? 0,
    spotsLeft: await countSpotsLeft(db, event),
    guestListPreview: await readGuestListPreview(db, event.id, guestStatusesShownTo(event)),
    ...await readCustomFieldsAndSections(db, event.id),
    chipIn: await readChipIn(db, event.id),
    viewerHasPaid: guest !== null && guest.paidAt !== null,
    questionnaire: await readQuestionnaire(db, event.id),
    viewerAnswers: await readViewerAnswers(db, event.id, viewer.id),
    ticketTiers: await readTicketTiers(db, event.id),
    viewerTicketCount: await countTicketsOf(db, event.id, viewer.id),
    viewerHasMuted: await hasMuted(db, event.id, viewer.id),
    datePoll: await readDatePoll(db, event.id, viewer.id),
    canViewerInviteMutuals: canInviteMutuals(event, guest?.status ?? null, rsvpSettings.rsvpOptions.allowsGuestsToInviteMutuals),
    linkedCommunity: await readLinkedCommunity(db, event.id, viewer.id, event.viewerRole !== null),
    viewerIsInterested: await isInterested(db, event.id, viewer.id),
    viewerHasPersonalReminder: await hasPersonalReminder(db, event.id, viewer.id),
    viewerFollowsHost: await isFollowing(db, viewer.id, event.host.id),
  }
}

export const EVENT_NOT_FOUND: ApiError = { error: 'event_not_found', message: 'This Event does not exist' }

const QUESTIONNAIRE_INCOMPLETE: ApiError = { error: 'questionnaire_incomplete', message: 'Answer every required question' }
const TICKET_TIER_NOT_FOUND: ApiError = { error: 'ticket_tier_not_found', message: 'This Ticket Tier does not exist' }

const NO_DATE_POLL: ApiError = { error: 'no_date_poll', message: 'This Event has a fixed date' }
const DATE_POLL_CLOSED: ApiError = { error: 'date_poll_closed', message: 'The Host already picked the date' }
const DATE_POLL_OPTION_NOT_FOUND: ApiError = { error: 'date_poll_option_not_found', message: 'This date is not one of the Date Poll\'s' }

const COMMUNITY_NOT_FOUND: ApiError = { error: 'community_not_found', message: 'This Community does not exist' }
const NOT_A_COMMUNITY_ADMIN: ApiError = { error: 'not_a_community_admin', message: 'Only the Community\'s Owner and Admins can link Events to it' }

const NOT_A_HOST: ApiError = { error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' }

/** The Event with `id` if `viewer` may see it: Drafts are visible only to their Host and Cohosts. */
export async function findVisibleEvent(db: Database, id: string, viewer: SessionUser): Promise<Event | undefined> {
  if (!UUID.test(id)) return undefined
  const event = await findEvent(db, id, viewer)
  if (event === undefined || (event.status === 'Draft' && event.viewerRole === null)) return undefined
  return event
}

/** The Event `id` if `user` is its Host or a Cohost, or `undefined` after answering 404. */
async function requireHostedEvent(db: Database, id: string, user: SessionUser, reply: FastifyReply): Promise<Event | undefined> {
  const event = await findVisibleEvent(db, id, user)
  if (event === undefined || event.viewerRole === null) {
    await reply.code(404).send(EVENT_NOT_FOUND)
    return undefined
  }
  return event
}

async function findEvent(db: Database, id: string, viewer: SessionUser): Promise<Event | undefined> {
  const [row] = await selectEvents(db, viewer).where(eq(events.id, id))
  return row === undefined ? undefined : toEvent(row, viewer)
}

/** Events with their Host's email, whether `viewer` is a Cohost of each, `viewer`'s Guest Status on each, and whether each shows "Date TBD". */
const selectEvents = (db: Database, viewer: SessionUser) => db.select({
  event: events, hostEmail: users.email, isViewerCohost: isCohostOf(db, viewer), viewerGuestStatus: guests.status, isDateTbd: isEventDateTbd(db),
})
  .from(events)
  .innerJoin(users, eq(users.id, events.hostId))
  .leftJoin(guests, and(eq(guests.eventId, events.id), eq(guests.userId, viewer.id)))

/** Whether `user` is a Cohost of the Event. */
export const isCohostOf = (db: Database, user: SessionUser) => exists(
  db.select({ userId: eventCohosts.userId }).from(eventCohosts)
    .where(and(eq(eventCohosts.eventId, events.id), eq(eventCohosts.userId, user.id))),
).mapWith(Boolean)

type EventRow = { event: typeof events.$inferSelect, hostEmail: string, isViewerCohost: boolean, viewerGuestStatus: GuestStatus | null, isDateTbd: boolean }

/**
 * The Event as `viewer` sees it: while its address is hidden until Going, a viewer who is neither a Host, a Cohost
 * nor Going sees only its city.
 */
function toEvent({ event, hostEmail, isViewerCohost, viewerGuestStatus, isDateTbd }: EventRow, viewer: SessionUser): Event {
  const viewerRole = event.hostId === viewer.id ? 'Host' : isViewerCohost ? 'Cohost' : null
  const isAddressHidden = event.isAddressHiddenUntilGoing && viewerRole === null && viewerGuestStatus !== 'Going'
  return {
    id: event.id,
    status: event.status,
    title: event.title,
    startsAt: event.startsAt.toISOString(),
    endsAt: event.endsAt?.toISOString() ?? null,
    timezone: event.timezone,
    locationText: isAddressHidden ? event.locationCity : event.locationText,
    locationCoordinates: isAddressHidden || event.locationLatitude === null || event.locationLongitude === null
      ? null
      : { latitude: event.locationLatitude, longitude: event.locationLongitude },
    locationCity: event.locationCity,
    description: event.description,
    titleFont: event.titleFont,
    theme: event.theme,
    effect: event.effect,
    host: { id: event.hostId, displayName: displayNameOf(hostEmail) },
    viewerRole,
    cover: toCover(event),
    capacity: event.capacity,
    waitlistEnabled: event.waitlistEnabled,
    plusOneLimit: event.plusOneLimit,
    requiresGuestApproval: event.requiresGuestApproval,
    visibility: event.visibility,
    guestListDisplay: event.guestListDisplay,
    isAddressHiddenUntilGoing: event.isAddressHiddenUntilGoing,
    isDateTbd,
  }
}

/** The coordinates of a picked Location Suggestion as the `events` columns hold them; none for a free-text location. */
const toLocationColumns = (coordinates: LocationCoordinates | undefined) => ({
  locationLatitude: coordinates?.latitude ?? null,
  locationLongitude: coordinates?.longitude ?? null,
})

/** The Cover an Event's or a Card's cover columns hold, if any. */
export function toCover(
  { coverPosterId, coverUploadKey, coverGifId }: { coverPosterId: string | null, coverUploadKey: string | null, coverGifId: string | null },
): Cover | null {
  if (coverUploadKey !== null) return { kind: 'Upload', url: `/covers/${coverUploadKey}` }
  if (coverGifId !== null) return { kind: 'Gif', gifId: coverGifId, url: giphyGifUrl(coverGifId) }
  // Only ids from the library are ever stored: `PUT /events/:id/cover` and `PUT /cards/:id/cover` reject every other.
  if (coverPosterId !== null) return { kind: 'Poster', posterId: coverPosterId as Extract<Cover, { kind: 'Poster' }>['posterId'] }
  return null
}
