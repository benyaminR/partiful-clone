import { and, asc, eq, ilike, notExists, or, sql } from 'drizzle-orm'
import type { SearchEventResult, SearchPersonResult, SearchResults, SearchTab, SessionUser } from '@partiful-clone/shared'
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
  const found = await selectHomeEvents(db, viewer, and(
    eq(events.status, 'Published'),
    eq(events.visibility, 'Public'),
    isNotPast,
    or(ilike(events.title, pattern), ilike(events.description, pattern), ilike(events.locationText, pattern)),
    notExists(db.select({ blockerId: blocks.blockerId }).from(blocks).where(or(
      and(eq(blocks.blockerId, viewer.id), eq(blocks.blockedId, events.hostId)),
      and(eq(blocks.blockerId, events.hostId), eq(blocks.blockedId, viewer.id)),
    ))),
  ))
  const starred = new Set((await db.select({ eventId: interests.eventId }).from(interests).where(eq(interests.userId, viewer.id))).map(({ eventId }) => eventId))
  return found.map((event) => ({ event, viewerIsInterested: starred.has(event.id) }))
}

async function searchPeople(db: Database, viewer: SessionUser, text: string): Promise<SearchPersonResult[]> {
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
  const people = rows.map(({ id, email, avatarKey }): SearchPersonResult => ({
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

