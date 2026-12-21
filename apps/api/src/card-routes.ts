import { randomUUID } from 'node:crypto'
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { desc, eq } from 'drizzle-orm'
import { z } from 'zod'
import {
  cardLink, createCardRequestSchema, pickGifCoverRequestSchema, pickPosterRequestSchema, type ApiError, type Card, type SessionUser,
} from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { toCover } from './event-routes.ts'
import { displayNameOf } from './guests.ts'
import { coverStorageKey, IMAGE_CONTENT_TYPES } from './images.ts'
import type { ObjectStorage } from './object-storage.ts'
import { cards, users } from './schema.ts'
import { readSignedInUser } from './sessions.ts'

type CardRow = typeof cards.$inferSelect
type CoverColumns = Pick<CardRow, 'coverPosterId' | 'coverUploadKey' | 'coverGifId'>

/** Create Cards, set their Covers, view a Card from its Card Link, and list Your Cards. */
export function registerCardRoutes(app: FastifyInstance, db: Database, accessTokenSecret: string, objectStorage: ObjectStorage): void {
  const requireSignedInUser = async (request: FastifyRequest, reply: FastifyReply): Promise<SessionUser | undefined> => {
    const user = await readSignedInUser(request.headers.authorization, accessTokenSecret)
    if (user === undefined) await reply.code(401).send(UNAUTHENTICATED)
    return user
  }

  /** The Card with `id` if `user` made it; otherwise answers 404 or 403 and gives `undefined`. */
  const requireOwnCard = async (id: string, user: SessionUser, reply: FastifyReply): Promise<CardRow | undefined> => {
    const card = await findCard(db, id)
    if (card === undefined) await reply.code(404).send(CARD_NOT_FOUND)
    else if (card.authorId !== user.id) await reply.code(403).send(NOT_YOUR_CARD)
    return card?.authorId === user.id ? card : undefined
  }

  /** Makes `cover` the Card's Cover, deleting the image of an earlier uploaded Cover. */
  async function replaceCover(card: CardRow, cover: CoverColumns, author: SessionUser): Promise<Card> {
    const [updated] = await db.update(cards).set(cover).where(eq(cards.id, card.id)).returning()
    if (card.coverUploadKey !== null) await objectStorage.deleteObject(coverStorageKey(card.coverUploadKey))
    return toCard(updated!, author.email)
  }

  app.post('/cards', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const parsed = createCardRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error))
    const [card] = await db.insert(cards).values({ authorId: user.id, ...parsed.data }).returning()
    return reply.code(201).send(toCard(card!, user.email))
  })

  app.get<{ Params: { id: string } }>('/cards/:id', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const card = await findCard(db, request.params.id)
    if (card === undefined) return reply.code(404).send(CARD_NOT_FOUND)
    const [author] = await db.select({ email: users.email }).from(users).where(eq(users.id, card.authorId))
    return toCard(card, author!.email)
  })

  app.get('/me/cards', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply

    const rows = await db.select().from(cards).where(eq(cards.authorId, user.id)).orderBy(desc(cards.createdAt))
    return { cards: rows.map((card) => toCard(card, user.email)) }
  })

  app.put<{ Params: { id: string } }>('/cards/:id/cover', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply
    const card = await requireOwnCard(request.params.id, user, reply)
    if (card === undefined) return reply

    const parsed = pickPosterRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error))
    return replaceCover(card, { coverPosterId: parsed.data.posterId, coverUploadKey: null, coverGifId: null }, user)
  })

  app.put<{ Params: { id: string } }>('/cards/:id/cover/gif', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply
    const card = await requireOwnCard(request.params.id, user, reply)
    if (card === undefined) return reply

    const parsed = pickGifCoverRequestSchema.safeParse(request.body)
    if (!parsed.success) return reply.code(400).send(invalidRequest(parsed.error))
    return replaceCover(card, { coverPosterId: null, coverUploadKey: null, coverGifId: parsed.data.gifId }, user)
  })

  app.put<{ Params: { id: string } }>('/cards/:id/cover/upload', async (request, reply) => {
    const user = await requireSignedInUser(request, reply)
    if (user === undefined) return reply
    const card = await requireOwnCard(request.params.id, user, reply)
    if (card === undefined) return reply

    const contentType = request.headers['content-type']?.split(';')[0]?.trim() ?? ''
    if (!IMAGE_CONTENT_TYPES.includes(contentType) || !Buffer.isBuffer(request.body)) {
      return reply.code(415).send({ error: 'unsupported_image', message: 'Choose a JPEG, PNG, HEIC or WebP image' } satisfies ApiError)
    }

    // Served by `GET /covers/:key`, as an Event's uploaded Cover is.
    const coverUploadKey = randomUUID()
    await objectStorage.putObject(coverStorageKey(coverUploadKey), request.body, contentType)
    return replaceCover(card, { coverPosterId: null, coverUploadKey, coverGifId: null }, user)
  })
}

async function findCard(db: Database, id: string): Promise<CardRow | undefined> {
  const cardId = z.uuid().safeParse(id)
  if (!cardId.success) return undefined
  const [card] = await db.select().from(cards).where(eq(cards.id, cardId.data))
  return card
}

function toCard(card: CardRow, authorEmail: string): Card {
  return {
    id: card.id,
    title: card.title,
    message: card.message,
    theme: card.theme,
    effect: card.effect,
    cover: toCover(card),
    link: cardLink(card.id),
    author: { id: card.authorId, displayName: displayNameOf(authorEmail) },
    createdAt: card.createdAt.toISOString(),
  }
}

const invalidRequest = (error: z.ZodError): ApiError =>
  ({ error: 'invalid_request', message: error.issues[0]?.message ?? 'The request is invalid' })

const UNAUTHENTICATED: ApiError = { error: 'unauthenticated', message: 'Log in to continue' }
const CARD_NOT_FOUND: ApiError = { error: 'card_not_found', message: 'This Card does not exist' }
const NOT_YOUR_CARD: ApiError = { error: 'not_your_card', message: 'Only the Card\'s author can change it' }
