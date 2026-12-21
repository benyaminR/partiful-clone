import { randomBytes } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { and, asc, eq, exists, ne, or } from 'drizzle-orm'
import { calendarSyncFeedPath, type ApiError, type CalendarSync, type SessionUser } from '@partiful-clone/shared'
import { renderCalendarSyncFeed } from './calendar-file.ts'
import type { Database } from './database.ts'
import { eventCohosts, events, guests, users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

/**
 * Calendar Sync: the signed-in User's personal Calendar Sync Feed, an `.ics` of the Events they are Going to or
 * Hosting that Google Calendar, iCal and Outlook add and fetch again. Its URL holds a secret token, which they may regenerate.
 */
export function registerCalendarSyncRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string): void {
  const requireSignedInUser = async (request: FastifyRequest, reply: FastifyReply): Promise<SessionUser | undefined> => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) await reply.code(401).send(unauthenticated)
    return user
  }

  app.get('/me/calendar-sync', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    const [user] = await db.select({ calendarSyncToken: users.calendarSyncToken }).from(users).where(eq(users.id, signedIn.id))
    if (user === undefined) return reply.code(401).send(unauthenticated)
    const token = user.calendarSyncToken ?? await issueCalendarSyncToken(db, signedIn.id)
    return { feedPath: calendarSyncFeedPath(token) } satisfies CalendarSync
  })

  app.post('/me/calendar-sync/regenerate', async (request, reply) => {
    const signedIn = await requireSignedInUser(request, reply)
    if (signedIn === undefined) return reply

    return { feedPath: calendarSyncFeedPath(await issueCalendarSyncToken(db, signedIn.id)) } satisfies CalendarSync
  })

  app.get<{ Params: { token: string } }>(calendarSyncFeedPath(':token'), async (request, reply) => {
    const [user] = await db.select({ id: users.id }).from(users).where(eq(users.calendarSyncToken, request.params.token))
    if (user === undefined) return reply.code(404).type('text/plain; charset=utf-8').send('This Calendar Sync Feed does not exist')
    return reply.type('text/calendar; charset=utf-8')
      .header('content-disposition', 'inline; filename="calendar-sync.ics"')
      .header('cache-control', 'no-store')
      .send(renderCalendarSyncFeed(await listGoingAndHostingEvents(db, user.id), new Date()))
  })
}

/** The Events, earliest first, that the User is Going to or Hosting (as Host or Cohost). Never a Draft. */
function listGoingAndHostingEvents(db: Database, userId: string) {
  return db.select().from(events).where(and(
    ne(events.status, 'Draft'),
    or(
      eq(events.hostId, userId),
      exists(db.select().from(eventCohosts).where(and(eq(eventCohosts.eventId, events.id), eq(eventCohosts.userId, userId)))),
      exists(db.select().from(guests).where(and(eq(guests.eventId, events.id), eq(guests.userId, userId), eq(guests.status, 'Going')))),
    ),
  )).orderBy(asc(events.startsAt))
}

/** Gives the User a new secret Calendar Sync token, which ends any feed URL they had before. */
async function issueCalendarSyncToken(db: Database, userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  await db.update(users).set({ calendarSyncToken: token }).where(eq(users.id, userId))
  return token
}

const unauthenticated: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }
