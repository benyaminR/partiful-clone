import type { FastifyInstance } from 'fastify'
import { calendarDayQuerySchema, calendarQuerySchema, type ApiError, type Calendar, type EventsOnDay } from '@partiful-clone/shared'
import { readCalendar, readEventsOnDay } from './calendar.ts'
import type { Database } from './database.ts'
import { readCity } from './explore.ts'
import { readSignedInUser } from './sessions.ts'

/** The Calendar tab: the viewer's Events in a range, and the Public Events of their Explore City on a day. */
export function registerCalendarRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string): void {
  app.get('/calendar', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const query = calendarQuerySchema.safeParse(request.query)
    if (!query.success) return reply.code(400).send({ error: 'invalid_request', message: 'Pick the range to show' } satisfies ApiError)
    return { entries: await readCalendar(db, user, new Date(query.data.from), new Date(query.data.to)) } satisfies Calendar
  })

  app.get('/calendar/day', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const query = calendarDayQuerySchema.safeParse(request.query)
    if (!query.success) return reply.code(400).send({ error: 'invalid_request', message: 'Pick a day and a City' } satisfies ApiError)
    const city = await readCity(db, query.data.cityId)
    if (city === undefined) return reply.code(404).send({ error: 'city_not_found', message: 'This City does not exist' } satisfies ApiError)
    return { events: await readEventsOnDay(db, user, city, query.data.date) } satisfies EventsOnDay
  })
}

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }
