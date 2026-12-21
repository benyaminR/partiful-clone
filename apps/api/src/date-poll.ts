import { and, asc, count, eq, exists, inArray, isNotNull, ne, not, sql, type SQL } from 'drizzle-orm'
import type { z } from 'zod'
import { formatEventTime, type DatePoll, type datePollRequestSchema, type Event } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { notify, type Transaction } from './notifications.ts'
import { datePollOptions, datePollVotes, events, feedPosts, guests } from './schema.ts'

/**
 * Replaces the Event's Date Poll Options, and the votes on them, with `request`'s, unless a winner was picked. The Event's
 * start and end become its soonest Date Poll Option's, so it sorts and turns Past by that date while it shows "Date TBD".
 */
export async function saveDatePoll(db: Database, eventId: string, { options }: z.output<typeof datePollRequestSchema>): Promise<{ kind: 'Saved' } | { kind: 'Winner picked' }> {
  const soonestFirst = options.map(({ startsAt, endsAt }) => ({ startsAt: new Date(startsAt), endsAt: endsAt === undefined ? null : new Date(endsAt) }))
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
  return db.transaction(async (tx) => {
    const current = await lockDatePollOptions(tx, eventId)
    if (hasWinner(current)) return { kind: 'Winner picked' }
    await tx.delete(datePollOptions).where(eq(datePollOptions.eventId, eventId))
    await tx.insert(datePollOptions).values(soonestFirst.map((option) => ({ eventId, ...option })))
    await tx.update(events).set(soonestFirst[0]!).where(eq(events.id, eventId))
    return { kind: 'Saved' }
  })
}

/** Removes the Event's Date Poll, so it keeps its soonest Date Poll Option's date as a fixed date, unless a winner was picked. */
export async function removeDatePoll(db: Database, eventId: string): Promise<{ kind: 'Removed' } | { kind: 'Winner picked' }> {
  return db.transaction(async (tx) => {
    const current = await lockDatePollOptions(tx, eventId)
    if (hasWinner(current)) return { kind: 'Winner picked' }
    await tx.delete(datePollOptions).where(eq(datePollOptions.eventId, eventId))
    return { kind: 'Removed' }
  })
}

/** The Event's Date Poll Options, locked until the transaction ends. */
const lockDatePollOptions = (tx: Transaction, eventId: string) =>
  tx.select().from(datePollOptions).where(eq(datePollOptions.eventId, eventId)).for('update')

/** Whether the Host picked one of the Date Poll Options as the winner. */
const hasWinner = (options: { pickedAt: Date | null }[]): boolean => options.some(({ pickedAt }) => pickedAt !== null)

/** The Event's Date Poll as `viewerId` sees it, or `null` when the Event has a fixed date. */
export async function readDatePoll(db: Database, eventId: string, viewerId: string): Promise<DatePoll | null> {
  const rows = await db.select({
    option: datePollOptions,
    voteCount: count(datePollVotes.userId),
    viewerHasVoted: sql<boolean>`coalesce(bool_or(${datePollVotes.userId} = ${viewerId}), false)`,
  })
    .from(datePollOptions)
    .leftJoin(datePollVotes, eq(datePollVotes.optionId, datePollOptions.id))
    .where(eq(datePollOptions.eventId, eventId))
    .groupBy(datePollOptions.id)
    .orderBy(asc(datePollOptions.startsAt))
  if (rows.length === 0) return null
  return {
    options: rows.map(({ option, voteCount, viewerHasVoted }) => ({
      id: option.id,
      startsAt: option.startsAt.toISOString(),
      endsAt: option.endsAt?.toISOString() ?? null,
      voteCount,
      viewerHasVoted,
    })),
    winningOptionId: rows.find(({ option }) => option.pickedAt !== null)?.option.id ?? null,
  }
}

/** Whether the Event shows "Date TBD": it has a Date Poll without a picked Date Poll Option. */
export async function isDateTbd(db: Database, eventId: string): Promise<boolean> {
  const options = await db.select({ pickedAt: datePollOptions.pickedAt }).from(datePollOptions).where(eq(datePollOptions.eventId, eventId))
  return options.length > 0 && !hasWinner(options)
}

/** The SQL twin of `isDateTbd` for the `events` row a query selects: it has Date Poll Options and none is picked. */
export const isEventDateTbd = (db: Database): SQL<boolean> => and(
  exists(db.select({ id: datePollOptions.id }).from(datePollOptions).where(eq(datePollOptions.eventId, events.id))),
  not(exists(db.select({ id: datePollOptions.id }).from(datePollOptions).where(and(eq(datePollOptions.eventId, events.id), isNotNull(datePollOptions.pickedAt))))),
)!.mapWith(Boolean)

/** What became of a User's Date Poll Votes. */
export type VoteOutcome = { kind: 'Saved' } | { kind: 'No Date Poll' } | { kind: 'Date Poll Option not found' } | { kind: 'Winner picked' }

/** Replaces `userId`'s Date Poll Votes on the Event with votes on `optionIds`, while its Date Poll has no winner. */
export async function saveDatePollVotes(db: Database, eventId: string, userId: string, optionIds: string[]): Promise<VoteOutcome> {
  return db.transaction(async (tx) => {
    const options = await lockDatePollOptions(tx, eventId)
    if (options.length === 0) return { kind: 'No Date Poll' }
    if (hasWinner(options)) return { kind: 'Winner picked' }
    const pollOptionIds = options.map(({ id }) => id)
    if (optionIds.some((id) => !pollOptionIds.includes(id))) return { kind: 'Date Poll Option not found' }

    await tx.delete(datePollVotes).where(and(inArray(datePollVotes.optionId, pollOptionIds), eq(datePollVotes.userId, userId)))
    const uniqueIds = [...new Set(optionIds)]
    if (uniqueIds.length > 0) await tx.insert(datePollVotes).values(uniqueIds.map((optionId) => ({ optionId, userId })))
    return { kind: 'Saved' }
  })
}

/** What became of a Host's pick of the Date Poll's winner. */
export type PickOutcome = { kind: 'Picked' } | { kind: 'Date Poll Option not found' } | { kind: 'Winner picked' }

/**
 * Makes the Date Poll Option `optionId` the Date Poll's winner, setting the Event's date to it, unless a winner was picked
 * before. On a Published Event, `pickerId` posts a Date Poll Result Post and every other Guest gets a Notification.
 */
export async function pickDatePollWinner(db: Database, event: Pick<Event, 'id' | 'status' | 'title' | 'timezone'>, optionId: string, pickerId: string): Promise<PickOutcome> {
  const eventId = event.id
  return db.transaction(async (tx) => {
    const options = await lockDatePollOptions(tx, eventId)
    const winner = options.find(({ id }) => id === optionId)
    if (winner === undefined) return { kind: 'Date Poll Option not found' }
    if (hasWinner(options)) return { kind: 'Winner picked' }

    await tx.update(datePollOptions).set({ pickedAt: sql`now()` }).where(eq(datePollOptions.id, winner.id))
    await tx.update(events).set({ startsAt: winner.startsAt, endsAt: winner.endsAt }).where(eq(events.id, eventId))
    if (event.status === 'Published') {
      await tx.insert(feedPosts).values({ eventId, authorId: pickerId, kind: 'Date Poll result', datePollOptionId: winner.id })
      const notified = await tx.select({ userId: guests.userId }).from(guests).where(and(eq(guests.eventId, eventId), ne(guests.userId, pickerId)))
      const date = formatEventTime({ startsAt: winner.startsAt, endsAt: winner.endsAt, timezone: event.timezone })
      await notify(tx, notified.map(({ userId }) => userId), { kind: 'Date Poll result', eventId, text: `${event.title} is on ${date}` })
    }
    return { kind: 'Picked' }
  })
}
