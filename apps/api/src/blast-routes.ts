import { randomUUID } from 'node:crypto'
import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { blastReplyRequestSchema, blastRequestSchema, type ApiError, type BlastImage } from '@partiful-clone/shared'
import { blastImageKey, blastImageStorageKey, findVisibleBlast, replyToBlast, sendBlast } from './blasts.ts'
import { isBlocked } from './blocks.ts'
import type { Database } from './database.ts'
import { EVENT_NOT_FOUND, findVisibleEvent } from './event-routes.ts'
import { IMAGE_CONTENT_TYPES } from './images.ts'
import type { ObjectStorage } from './object-storage.ts'
import { readSignedInUser } from './sessions.ts'

/** Send Blasts from the Host Action Bar, with an optional image uploaded first, and reply to them on the Activity Feed. */
export function registerBlastRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string, objectStorage: ObjectStorage): void {
  app.post<{ Params: { id: string } }>('/events/:id/blast-images', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const contentType = request.headers['content-type']?.split(';')[0]?.trim() ?? ''
    if (!IMAGE_CONTENT_TYPES.includes(contentType) || !Buffer.isBuffer(request.body)) {
      return reply.code(415).send({ error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' } satisfies ApiError)
    }
    const imageId = randomUUID()
    await objectStorage.putObject(blastImageStorageKey(blastImageKey(event.id, imageId)), request.body, contentType)
    return reply.code(201).send({ imageId } satisfies BlastImage)
  })

  app.post<{ Params: { id: string } }>('/events/:id/blasts', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)
    if (event.viewerRole === null) return reply.code(403).send(NOT_A_HOST)

    const parsed = blastRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error))
    const { text, recipients, imageId } = parsed.data
    const imageKey = imageId === undefined ? null : blastImageKey(event.id, imageId)
    if (imageKey !== null && await objectStorage.readObject(blastImageStorageKey(imageKey)) === undefined) {
      return reply.code(404).send(BLAST_IMAGE_NOT_FOUND)
    }

    const blast = await sendBlast(db, { event, authorId: user.id, text, recipients, imageKey })
    return reply.code(201).send(blast)
  })

  app.post<{ Params: { id: string, blastId: string } }>('/events/:id/blasts/:blastId/replies', async (request, reply) => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) return reply.code(401).send(UNAUTHENTICATED)
    const event = await findVisibleEvent(db, request.params.id, user)
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND)

    // A Blast is only for its recipients and the Event's Hosts and Cohosts: to anyone else it does not exist.
    const blastId = z.uuid().safeParse(request.params.blastId)
    const blast = blastId.success ? await findVisibleBlast(db, event, blastId.data, user.id) : undefined
    if (blast === undefined) return reply.code(404).send(BLAST_NOT_FOUND)
    // A User the Event's Host Blocks can't comment on the Host's Event, and a reply to a Blast lands on its Activity Feed (SPEC 2.5).
    if (await isBlocked(db, event.host.id, user.id)) return reply.code(403).send(CANNOT_REPLY)

    const parsed = blastReplyRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error))

    return reply.code(201).send(await replyToBlast(db, { event, blast, authorId: user.id, text: parsed.data.text }))
  })

  app.get<{ Params: { eventId: string, imageId: string } }>('/blast-images/:eventId/:imageId', async (request, reply) => {
    const eventId = z.uuid().safeParse(request.params.eventId)
    const imageId = z.uuid().safeParse(request.params.imageId)
    const image = eventId.success && imageId.success
      ? await objectStorage.readObject(blastImageStorageKey(blastImageKey(eventId.data, imageId.data)))
      : undefined
    if (image === undefined) return reply.code(404).send(BLAST_IMAGE_NOT_FOUND)
    return reply.type(image.contentType).header('cache-control', 'public, max-age=31536000, immutable').send(Buffer.from(image.body))
  })
}

const invalidRequest = (error: z.ZodError): ApiError => ({ error: 'invalid_request', message: error.issues[0]?.message ?? 'The request is invalid' })

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }
const NOT_A_HOST: ApiError = { error: 'not_a_host', message: 'Only the Event\'s Host and Cohosts can send a Blast' }
const BLAST_NOT_FOUND: ApiError = { error: 'blast_not_found', message: 'This Blast does not exist' }
const CANNOT_REPLY: ApiError = { error: 'cannot_reply', message: 'You can\'t reply to this Blast' }
const BLAST_IMAGE_NOT_FOUND: ApiError = { error: 'blast_image_not_found', message: 'This image does not exist' }
