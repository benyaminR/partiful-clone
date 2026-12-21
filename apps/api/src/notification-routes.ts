import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import type { ApiError } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { isInInbox, markNotificationsRead, readNotificationInbox } from './notifications.ts'
import { readSignedInUser } from './sessions.ts'

/** The signed-in User's Notification inbox: list it, and mark one or every Notification read. */
export function registerNotificationRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string): void {
  app.get('/notifications', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    return readNotificationInbox(db, user.id)
  })

  app.post('/notifications/read', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    await markNotificationsRead(db, user.id)
    return readNotificationInbox(db, user.id)
  })

  app.post<{ Params: { id: string } }>('/notifications/:id/read', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)

    const id = z.uuid().safeParse(request.params.id)
    if (!id.success || !(await isInInbox(db, user.id, id.data))) return reply.code(404).send(NOTIFICATION_NOT_FOUND)
    await markNotificationsRead(db, user.id, id.data)
    return readNotificationInbox(db, user.id)
  })
}

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }

const NOTIFICATION_NOT_FOUND: ApiError = { error: 'notification_not_found', message: 'This Notification does not exist' }
