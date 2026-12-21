// The database schema (Drizzle). Tables are added by the tickets that need them;
// run `pnpm db:generate` after a change to write the migration into ./drizzle.
import { date, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core'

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
