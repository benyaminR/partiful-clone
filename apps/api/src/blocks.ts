import { and, asc, eq, notExists, type SQL } from 'drizzle-orm'
import type { BlockList } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { displayNameOf } from './guests.ts'
import { blocks, users } from './schema.ts'

/** Makes the blocker Block the blocked User; Blocking again changes nothing. */
export async function block(db: Database, blockerId: string, blockedId: string): Promise<void> {
  await db.insert(blocks).values({ blockerId, blockedId }).onConflictDoNothing()
}

/** Stops the blocker Blocking the blocked User, if they did. */
export async function unblock(db: Database, blockerId: string, blockedId: string): Promise<void> {
  await db.delete(blocks).where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)))
}

/** Whether `blockerId` Blocks `blockedId`. */
export async function isBlocked(db: Database, blockerId: string, blockedId: string): Promise<boolean> {
  const [row] = await db.select({ blockerId: blocks.blockerId }).from(blocks)
    .where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)))
  return row !== undefined
}

/** The User's Block List: the Users they Block, by display name. */
export async function readBlockList(db: Database, blockerId: string): Promise<BlockList> {
  const rows = await db.select({ id: users.id, email: users.email }).from(blocks)
    .innerJoin(users, eq(users.id, blocks.blockedId))
    .where(eq(blocks.blockerId, blockerId))
    .orderBy(asc(users.email), asc(users.id))
  return { blockedUsers: rows.map(({ id, email }) => ({ id, displayName: displayNameOf(email) })) }
}

/** Matches the `users` rows that do not Block `userId`: those `userId` may invite (SPEC 2.5). */
export const doesNotBlock = (db: Database, userId: string): SQL =>
  notExists(db.select({ blockerId: blocks.blockerId }).from(blocks).where(and(eq(blocks.blockerId, users.id), eq(blocks.blockedId, userId))))
