import { and, eq } from 'drizzle-orm'
import type { Database } from './database.ts'
import { interests } from './schema.ts'

/** Stars the Event Interested for the User; starring it again changes nothing. */
export async function starInterested(db: Database, eventId: string, userId: string): Promise<void> {
  await db.insert(interests).values({ eventId, userId }).onConflictDoNothing()
}

/** Takes the User's Interested star off the Event, if they starred it. */
export async function unstarInterested(db: Database, eventId: string, userId: string): Promise<void> {
  await db.delete(interests).where(and(eq(interests.eventId, eventId), eq(interests.userId, userId)))
}

/** Whether the User starred the Event Interested. */
export async function isInterested(db: Database, eventId: string, userId: string): Promise<boolean> {
  const [row] = await db.select({ userId: interests.userId }).from(interests)
    .where(and(eq(interests.eventId, eventId), eq(interests.userId, userId)))
  return row !== undefined
}
