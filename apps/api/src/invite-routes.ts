import type { FastifyInstance, FastifyReply } from 'fastify'
import { inviteMutualsRequestSchema, type ApiError, type Event, type InvitePicker, type SessionUser } from '@partiful-clone/shared'
import { readInvitableContactMatches } from './contact-matching.ts'
import type { Database } from './database.ts'
import { EVENT_NOT_FOUND, findVisibleEvent, isPast } from './event-routes.ts'
import { readGuest } from './guests.ts'
import { canInviteMutuals, inviteMutuals, readInvitableMutuals } from './mutuals.ts'
import { readRsvpSettings } from './rsvp-options.ts'
import { readSignedInUser } from './sessions.ts'

/** The Invite Picker of an Event, and inviting Mutuals and Contact Matches from it. */
export function registerInviteRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string, clock: () => Date): void {
  /** The Event `id` if the signed-in User may invite their Mutuals to it, or `undefined` after answering. */
  async function requireInviter(authorization: string | undefined, id: string, reply: FastifyReply): Promise<{ user: SessionUser, event: Event } | undefined> {
    const user = await readSignedInUser(authorization, accessTokenSecret)
    if (user === undefined) {
      await reply.code(401).send({ error: 'unauthenticated', message: 'Log in to continue' } satisfies ApiError)
      return undefined
    }
    const event = await findVisibleEvent(db, id, user)
    if (event === undefined) {
      await reply.code(404).send(EVENT_NOT_FOUND)
      return undefined
    }
    const guest = await readGuest(db, event.id, user.id)
    const { rsvpOptions } = await readRsvpSettings(db, event.id)
    if (!canInviteMutuals(event, guest?.status ?? null, rsvpOptions.allowsGuestsToInviteMutuals)) {
      await reply.code(403).send(CANNOT_INVITE_MUTUALS)
      return undefined
    }
    return { user, event }
  }

  app.get<{ Params: { id: string } }>('/events/:id/mutuals', async (request, reply) => {
    const inviter = await requireInviter(request.headers.authorization, request.params.id, reply)
    if (inviter === undefined) return reply

    return readInvitePicker(inviter.event, inviter.user.id)
  })

  app.post<{ Params: { id: string } }>('/events/:id/invites', async (request, reply) => {
    const inviter = await requireInviter(request.headers.authorization, request.params.id, reply)
    if (inviter === undefined) return reply
    const { user, event } = inviter

    const parsed = inviteMutualsRequestSchema.safeParse(request.body)
    if (!parsed.success) {
      return reply.code(400).send({ error: 'invalid_request', message: parsed.error.issues[0]?.message ?? 'The request is invalid' } satisfies ApiError)
    }
    if (event.status !== 'Published') {
      return reply.code(409).send({ error: 'not_published', message: 'You can only invite Mutuals to a Published Event' } satisfies ApiError)
    }
    if (isPast(event, clock())) {
      return reply.code(409).send({ error: 'event_past', message: 'You can\'t invite Mutuals to a Past Event' } satisfies ApiError)
    }

    const outcome = await inviteMutuals(db, { event, inviter: user, userIds: parsed.data.userIds })
    if (outcome === 'Not a Mutual') {
      return reply.code(409).send({ error: 'not_a_mutual', message: 'You can only invite your Mutuals and Contact Matches' } satisfies ApiError)
    }
    return readInvitePicker(event, user.id)
  })

  /** The User's Mutuals and Contact Matches left to invite to the Event; a Contact Match who is a Mutual is listed as a Mutual. */
  async function readInvitePicker(event: Event, userId: string): Promise<InvitePicker> {
    const mutuals = await readInvitableMutuals(db, event, userId)
    const mutualIds = new Set(mutuals.map(({ id }) => id))
    const contactMatches = (await readInvitableContactMatches(db, event, userId)).filter(({ id }) => !mutualIds.has(id))
    return { mutuals, contactMatches }
  }
}

const CANNOT_INVITE_MUTUALS: ApiError = { error: 'cannot_invite_mutuals', message: 'You can\'t invite Mutuals to this Event' }
