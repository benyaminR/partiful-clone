import { z } from 'zod'
import { coverSchema } from './covers.ts'
import { DEFAULT_EFFECT, DEFAULT_THEME, LINK_SCHEME, effectSchema, themeSchema } from './events.ts'

/** The deep link that opens a Card in the app, e.g. `partiful-clone://card/{id}` (ADR-0005). */
export const cardLink = (cardId: string): string => `${LINK_SCHEME}://card/${cardId}`

export const MAX_CARD_TITLE_LENGTH = 200
export const MAX_CARD_MESSAGE_LENGTH = 2000

/** `POST /cards`: a new Card. Its Cover is set afterwards, as an Event's is. */
export const createCardRequestSchema = z.object({
  title: z.string().trim().min(1, { error: 'Give your Card a title' }).max(MAX_CARD_TITLE_LENGTH, { error: 'The title is too long' }),
  message: z.string().trim().max(MAX_CARD_MESSAGE_LENGTH, { error: 'The message is too long' }),
  theme: themeSchema.default(DEFAULT_THEME),
  effect: effectSchema.default(DEFAULT_EFFECT),
})

export type CreateCardRequest = z.input<typeof createCardRequestSchema>

/** A Card: a shareable page with a Cover, title and message, drawn on its Theme under its Effect, with no RSVP. */
export const cardSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  message: z.string(),
  theme: themeSchema,
  effect: effectSchema,
  cover: coverSchema.nullable(),
  link: z.string(),
  /** The User who made it. */
  author: z.object({ id: z.uuid(), displayName: z.string() }),
  createdAt: z.iso.datetime({ offset: true }),
})

export type Card = z.infer<typeof cardSchema>

/** `GET /me/cards`: Your Cards, newest first. */
export const cardsSchema = z.object({ cards: z.array(cardSchema) })

export type Cards = z.infer<typeof cardsSchema>
