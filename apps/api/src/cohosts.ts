import { randomBytes } from 'node:crypto'
import { and, asc, eq, ne, notExists } from 'drizzle-orm'
import { cohostLink, type ManageHosts, type SessionUser } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { displayNameOf } from './guests.ts'
import { notify } from './notifications.ts'
import { cohostLinks, eventCohosts, events, guests, users } from './schema.ts'

/** What Manage Hosts shows for the Event: its Host, its Cohosts (earliest added first), the Guests who could become Cohosts and its Cohost Link. */
export async function readManageHosts(db: Database, eventId: string): Promise<ManageHosts> {
  const [host] = await db.select({ id: users.id, email: users.email }).from(events)
    .innerJoin(users, eq(users.id, events.hostId))
    .where(eq(events.id, eventId))
  const cohosts = await db.select({ id: users.id, email: users.email }).from(eventCohosts)
    .innerJoin(users, eq(users.id, eventCohosts.userId))
    .where(eq(eventCohosts.eventId, eventId))
    .orderBy(asc(eventCohosts.createdAt), asc(users.id))
  const others = await db.select({ id: users.id, email: users.email }).from(guests)
    .innerJoin(users, eq(users.id, guests.userId))
    .where(and(
      eq(guests.eventId, eventId),
      ne(guests.userId, host!.id),
      notExists(db.select({ userId: eventCohosts.userId }).from(eventCohosts)
        .where(and(eq(eventCohosts.eventId, eventId), eq(eventCohosts.userId, guests.userId)))),
    ))
    .orderBy(asc(guests.createdAt), asc(guests.id))
  const [link] = await db.select({ token: cohostLinks.token }).from(cohostLinks).where(eq(cohostLinks.eventId, eventId))
  return {
    host: { id: host!.id, displayName: displayNameOf(host!.email) },
    cohosts: cohosts.map(({ id, email }) => ({ id, displayName: displayNameOf(email) })),
    guests: others.map(({ id, email }) => ({ id, displayName: displayNameOf(email) })),
    cohostLink: link === undefined ? null : cohostLink(link.token),
  }
}

/** Makes the User a Cohost of the Event and notifies them; nothing changes if they already are one. */
export async function addCohost(db: Database, eventId: string, userId: string, { addedBy, eventTitle }: { addedBy: SessionUser, eventTitle: string }): Promise<void> {
  await db.transaction(async (tx) => {
    const added = await tx.insert(eventCohosts).values({ eventId, userId }).onConflictDoNothing().returning({ userId: eventCohosts.userId })
    await notify(tx, added.map((cohost) => cohost.userId), {
      kind: 'Cohost invite',
      eventId,
      text: `${displayNameOf(addedBy.email)} made you a Cohost of ${eventTitle}`,
    })
  })
}

/** Makes the User a Cohost of the Event through its Cohost Link; nothing changes if they already are one. */
export async function joinAsCohost(db: Database, eventId: string, userId: string): Promise<void> {
  await db.insert(eventCohosts).values({ eventId, userId }).onConflictDoNothing()
}

/** Takes the User's host powers on the Event away; they stay a Guest in their Guest Status. Whether they were a Cohost. */
export async function removeCohost(db: Database, eventId: string, userId: string): Promise<boolean> {
  const removed = await db.delete(eventCohosts).where(and(eq(eventCohosts.eventId, eventId), eq(eventCohosts.userId, userId)))
    .returning({ userId: eventCohosts.userId })
  return removed.length > 0
}

/** Turns Add Cohost Via Link on or off. On keeps the current Cohost Link, or makes a new one; off retires it for good. */
export async function setCohostLink(db: Database, eventId: string, isEnabled: boolean): Promise<void> {
  if (!isEnabled) {
    await db.delete(cohostLinks).where(eq(cohostLinks.eventId, eventId))
    return
  }
  await db.insert(cohostLinks).values({ eventId, token: randomBytes(18).toString('base64url') }).onConflictDoNothing()
}

/** The Event whose Cohost Link has `token`, while Add Cohost Via Link is on. */
export async function findEventOfCohostLink(db: Database, token: string): Promise<string | undefined> {
  const [link] = await db.select({ eventId: cohostLinks.eventId }).from(cohostLinks).where(eq(cohostLinks.token, token))
  return link?.eventId
}
