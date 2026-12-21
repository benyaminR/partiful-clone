import { and, asc, eq, ilike, notExists, or, sql } from 'drizzle-orm'
import type { SearchEventResult, SearchUserResult, SearchResults, SearchTab, SessionUser } from '@partiful-clone/shared'
import { doesNotBlock } from './blocks.ts'
import type { Database } from './database.ts'
import { isNotPast, selectHomeEvents } from './event-routes.ts'
import { displayNameOf } from './guests.ts'
import { readMutuals } from './mutuals.ts'
import { blocks, events, follows, interests, users } from './schema.ts'

/**
 * Global search: the Events tab holds upcoming Published Public Events matching the text in title, description or
 * location; the People tab holds Users matching it in their name, Mutuals first. All holds both. Users who Block the
 * viewer or whom the viewer Blocks never appear, nor do the Events they host.
 */
export async function search(db: Database, viewer: SessionUser, text: string, tab: SearchTab): Promise<SearchResults> {
  return {
    events: tab === 'People' ? [] : await searchEvents(db, viewer, text),
    people: tab === 'Events' ? [] : await searchPeople(db, viewer, text),
  }
}

async function searchEvents(db: Database, viewer: SessionUser, text: string): Promise<SearchEventResult[]> {
  const pattern = containsPattern(text)
  const matching = await selectHomeEvents(db, viewer, and(
    isPublicUpcomingFor(db, viewer),
    or(ilike(events.title, pattern), ilike(events.description, pattern), ilike(events.locationText, pattern)),
  ))
  const starred = new Set((await db.select({ eventId: interests.eventId }).from(interests).where(eq(interests.userId, viewer.id))).map(({ eventId }) => eventId))
  return matching.map((event) => ({ event, viewerIsInterested: starred.has(event.id) }))
}

/**
 * Whether an Event is one Search and Explore may show the viewer: Published, Public and not Past, hosted by no User who Blocks
 * the viewer or whom the viewer Blocks.
 */
export const isPublicUpcomingFor = (db: Database, viewer: SessionUser) => and(isPublicFor(db, viewer), isNotPast)

/** Whether an Event is Published and Public, hosted by no User who Blocks the viewer or whom the viewer Blocks, Past or not. */
export function isPublicFor(db: Database, viewer: SessionUser) {
  return and(
    eq(events.status, 'Published'),
    eq(events.visibility, 'Public'),
    notExists(db.select({ blockerId: blocks.blockerId }).from(blocks).where(or(
      and(eq(blocks.blockerId, viewer.id), eq(blocks.blockedId, events.hostId)),
      and(eq(blocks.blockerId, events.hostId), eq(blocks.blockedId, viewer.id)),
    ))),
  )
}

async function searchPeople(db: Database, viewer: SessionUser, text: string): Promise<SearchUserResult[]> {
  const pattern = containsPattern(text)
  const emailName = sql`split_part(${users.email}, '@', 1)`
  const rows = await db.select({ id: users.id, email: users.email, avatarKey: users.avatarKey }).from(users)
    .where(and(
      sql`${users.id} <> ${viewer.id}`,
      or(
        ilike(users.firstName, pattern),
        ilike(users.lastName, pattern),
        ilike(sql`concat_ws(' ', ${users.firstName}, ${users.lastName})`, pattern),
        ilike(emailName, pattern),
      ),
      doesNotBlock(db, viewer.id),
      notExists(db.select({ blockerId: blocks.blockerId }).from(blocks).where(and(eq(blocks.blockerId, viewer.id), eq(blocks.blockedId, users.id)))),
    ))
    .orderBy(asc(users.email), asc(users.id))
  const mutualIds = new Set((await readMutuals(db, viewer.id)).map(({ id }) => id))
  const followedIds = new Set((await db.select({ id: follows.followeeId }).from(follows).where(eq(follows.followerId, viewer.id))).map(({ id }) => id))
  const people = rows.map(({ id, email, avatarKey }): SearchUserResult => ({
    id,
    displayName: displayNameOf(email),
    avatarUrl: avatarKey === null ? null : `/avatars/${avatarKey}`,
    isMutual: mutualIds.has(id),
    viewerFollows: followedIds.has(id),
  }))
  return [...people.filter(({ isMutual }) => isMutual), ...people.filter(({ isMutual }) => !isMutual)]
}

/** A LIKE pattern matching `text` anywhere, with its wildcards taken literally. */
const containsPattern = (text: string): string => `%${text.replace(/[\\%_]/g, '\\$&')}%`
