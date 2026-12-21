// The database schema (Drizzle). Tables are added by the tickets that need them;
// run `pnpm db:generate` after a change to write the migration into ./drizzle.
import { DEFAULT_EFFECT, DEFAULT_THEME, DEFAULT_TITLE_FONT, EVENT_STATUSES, type Effect, type Theme, type TitleFont } from '@partiful-clone/shared'
import { date, index, pgEnum, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  firstName: text('first_name'),
  lastName: text('last_name'),
  /** Key of the User's photo in object storage. */
  avatarKey: text('avatar_key'),
  /** The year is private: only the month and day are ever shown to other Users. */
  birthday: date('birthday'),
  /** E.164, used only for contact matching and never shown to other Users. */
  phoneE164: text('phone_e164'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/** One row per live session. Only a hash of the refresh token is stored. */
export const refreshTokens = pgTable('refresh_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const eventStatus = pgEnum('event_status', EVENT_STATUSES)

/** An Event. Times are stored in UTC with the IANA zone they are shown in. */
export const events = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  hostId: uuid('host_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: eventStatus('status').notNull().default('Draft'),
  title: text('title').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  timezone: text('timezone').notNull(),
  locationText: text('location_text'),
  description: text('description'),
  titleFont: text('title_font').$type<TitleFont>().notNull().default(DEFAULT_TITLE_FONT),
  theme: text('theme').$type<Theme>().notNull().default(DEFAULT_THEME),
  effect: text('effect').$type<Effect>().notNull().default(DEFAULT_EFFECT),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('events_host_id_idx').on(table.hostId)])
