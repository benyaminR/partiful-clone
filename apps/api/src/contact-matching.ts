import { and, asc, eq, inArray, ne, notExists } from 'drizzle-orm'
import type { ContactMatch, Event } from '@partiful-clone/shared'
import { doesNotBlock } from './blocks.ts'
import type { Database } from './database.ts'
import { displayNameOf } from './guests.ts'
import { contactMatches, eventCohosts, guests, users } from './schema.ts'

/**
 * Contact Matching: makes the Users whose phone number is one of `phoneNumbers` (E.164) the User's Contact Matches,
 * replacing those of their previous Contact Matching, and gives them by display name. The User never matches themself.
 */
export async function matchContacts(db: Database, userId: string, phoneNumbers: string[]): Promise<ContactMatch[]> {
  await db.transaction(async (tx) => {
    await tx.delete(contactMatches).where(eq(contactMatches.userId, userId))
    if (phoneNumbers.length === 0) return
    const matched = await tx.select({ id: users.id }).from(users)
      .where(and(inArray(users.phoneE164, phoneNumbers), ne(users.id, userId)))
    if (matched.length === 0) return
    await tx.insert(contactMatches).values(matched.map(({ id }) => ({ userId, matchedUserId: id })))
  })
  return readContactMatches(db, userId)
}

/** The User's Contact Matches, by display name. */
export async function readContactMatches(db: Database, userId: string): Promise<ContactMatch[]> {
  return (await contactMatchesQuery(db, userId)).map(toContactMatch)
}

/** The User's Contact Matches who are not yet the Event's Host, a Cohost or a Guest, and do not Block the User, by display name. */
export async function readInvitableContactMatches(db: Database, event: Pick<Event, 'id' | 'host'>, userId: string): Promise<ContactMatch[]> {
  const rows = await contactMatchesQuery(db, userId, and(
    ne(users.id, event.host.id),
    notExists(db.select({ userId: eventCohosts.userId }).from(eventCohosts)
      .where(and(eq(eventCohosts.eventId, event.id), eq(eventCohosts.userId, users.id)))),
    notExists(db.select({ id: guests.id }).from(guests)
      .where(and(eq(guests.eventId, event.id), eq(guests.userId, users.id)))),
    doesNotBlock(db, userId),
  ))
  return rows.map(toContactMatch)
}

function contactMatchesQuery(db: Database, userId: string, where?: ReturnType<typeof and>) {
  return db.select({ id: users.id, email: users.email }).from(contactMatches)
    .innerJoin(users, eq(users.id, contactMatches.matchedUserId))
    .where(and(eq(contactMatches.userId, userId), where))
    .orderBy(asc(users.email), asc(users.id))
}

const toContactMatch = ({ id, email }: { id: string, email: string }): ContactMatch => ({ id, displayName: displayNameOf(email) })
