import { and, asc, eq, ne, notExists } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import type { Event, GuestStatus, Mutual, SessionUser } from '@partiful-clone/shared'
import { doesNotBlock } from './blocks.ts'
import { readContactMatches, readInvitableContactMatches } from './contact-matching.ts'
import type { Database } from './database.ts'
import { displayNameOf } from './guests.ts'
import { notify } from './notifications.ts'
import { readOptedOutUserIds } from './opt-outs.ts'
import { eventCohosts, guests, users } from './schema.ts'

/** The User's Mutuals: every other User who was Going to at least one of the same Events, by display name. */
export async function readMutuals(db: Database, userId: string): Promise<Mutual[]> {
  const rows = await mutualsQuery(db, userId)
  return rows.map(toMutual)
}

/** The Invite Picker: the User's Mutuals who are not yet the Event's Host, a Cohost or a Guest, and do not Block the User, by display name. */
export async function readInvitableMutuals(db: Database, event: Pick<Event, 'id' | 'host'>, userId: string): Promise<Mutual[]> {
  const rows = await mutualsQuery(db, userId, and(
    ne(users.id, event.host.id),
    notExists(db.select({ userId: eventCohosts.userId }).from(eventCohosts)
      .where(and(eq(eventCohosts.eventId, event.id), eq(eventCohosts.userId, users.id)))),
    notExists(db.select({ id: guests.id }).from(guests)
      .where(and(eq(guests.eventId, event.id), eq(guests.userId, users.id)))),
    doesNotBlock(db, userId),
  ))
  return rows.map(toMutual)
}

/**
 * Whether the viewer may invite their Mutuals to the Event: a Host or Cohost always, a Going or Maybe Guest
 * while the Event allows Guests to invite Mutuals.
 */
export const canInviteMutuals = (
  { viewerRole }: Pick<Event, 'viewerRole'>, viewerGuestStatus: GuestStatus | null, allowsGuestsToInviteMutuals: boolean,
): boolean => viewerRole !== null || (allowsGuestsToInviteMutuals && (viewerGuestStatus === 'Going' || viewerGuestStatus === 'Maybe'))

export type InviteMutualsOutcome = 'Invited' | 'Not a Mutual'

/**
 * Makes the inviter's Mutuals and Contact Matches Invited Guests of the Event and notifies them. Those who already are
 * the Event's Host, a Cohost or a Guest, those who Block the inviter and those who opted out of the Event's Host's invites
 * are silently left as they are and get no Notification; if any User is neither the inviter's Mutual nor their Contact
 * Match, nobody is invited.
 */
export async function inviteMutuals(
  db: Database, { event, inviter, userIds }: { event: Pick<Event, 'id' | 'title' | 'host'>, inviter: SessionUser, userIds: string[] },
): Promise<InviteMutualsOutcome> {
  const reachableIds = new Set([...await readMutuals(db, inviter.id), ...await readContactMatches(db, inviter.id)].map(({ id }) => id))
  if (!userIds.every((userId) => reachableIds.has(userId))) return 'Not a Mutual'
  const invitableIds = new Set([
    ...await readInvitableMutuals(db, event, inviter.id), ...await readInvitableContactMatches(db, event, inviter.id),
  ].map(({ id }) => id))
  const optedOutIds = await readOptedOutUserIds(db, event.host.id, [...invitableIds])
  const inviteeIds = [...new Set(userIds)].filter((userId) => invitableIds.has(userId) && !optedOutIds.has(userId))
  if (inviteeIds.length === 0) return 'Invited'

  await db.transaction(async (tx) => {
    const invited = await tx.insert(guests).values(inviteeIds.map((userId) => ({ eventId: event.id, userId, status: 'Invited' as const })))
      .onConflictDoNothing().returning({ userId: guests.userId })
    await notify(tx, invited.map(({ userId }) => userId), {
      kind: 'Guest invite',
      eventId: event.id,
      text: `${displayNameOf(inviter.email)} invited you to ${event.title}`,
    })
  })
  return 'Invited'
}

/** The Users who were Going to an Event the User was Going to, besides the User, matching `where`. */
function mutualsQuery(db: Database, userId: string, where?: ReturnType<typeof and>) {
  const viewerGuest = alias(guests, 'viewer_guest')
  const mutualGuest = alias(guests, 'mutual_guest')
  return db.selectDistinct({ id: users.id, email: users.email }).from(viewerGuest)
    .innerJoin(mutualGuest, and(eq(mutualGuest.eventId, viewerGuest.eventId), eq(mutualGuest.status, 'Going'), ne(mutualGuest.userId, userId)))
    .innerJoin(users, eq(users.id, mutualGuest.userId))
    .where(and(eq(viewerGuest.userId, userId), eq(viewerGuest.status, 'Going'), where))
    .orderBy(asc(users.email), asc(users.id))
}

const toMutual = ({ id, email }: { id: string, email: string }): Mutual => ({ id, displayName: displayNameOf(email) })
