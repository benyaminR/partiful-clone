import { and, asc, eq, inArray } from 'drizzle-orm'
import type { OptOutList } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { displayNameOf } from './guests.ts'
import { optOuts, users } from './schema.ts'

/** Makes the User Opt-Out of the Host's invites; opting out again changes nothing. */
export async function optOut(db: Database, userId: string, hostId: string): Promise<void> {
  await db.insert(optOuts).values({ userId, hostId }).onConflictDoNothing()
}

/** Takes the Host off the User's Opt-Out List, if they were on it. */
export async function removeOptOut(db: Database, userId: string, hostId: string): Promise<void> {
  await db.delete(optOuts).where(and(eq(optOuts.userId, userId), eq(optOuts.hostId, hostId)))
}

/** The User's Opt-Out List: the Hosts whose invites they get no more, by display name. */
export async function readOptOutList(db: Database, userId: string): Promise<OptOutList> {
  const rows = await db.select({ id: users.id, email: users.email }).from(optOuts)
    .innerJoin(users, eq(users.id, optOuts.hostId))
    .where(eq(optOuts.userId, userId))
    .orderBy(asc(users.email), asc(users.id))
  return { hosts: rows.map(({ id, email }) => ({ id, displayName: displayNameOf(email) })) }
}

/** Those of `userIds` who opted out of the Host's invites. */
export async function readOptedOutUserIds(db: Database, hostId: string, userIds: string[]): Promise<Set<string>> {
  if (userIds.length === 0) return new Set()
  const rows = await db.select({ userId: optOuts.userId }).from(optOuts)
    .where(and(eq(optOuts.hostId, hostId), inArray(optOuts.userId, userIds)))
  return new Set(rows.map(({ userId }) => userId))
}
