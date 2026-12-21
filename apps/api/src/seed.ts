import type { Database } from './database.ts'
import { hashPassword } from './passwords.ts'
import { users } from './schema.ts'

/** Every seeded User logs in with this password. Documented in README.md and .env.example. */
const SEEDED_USER_PASSWORD = 'partiful-test'

/** Seeded Users log in as `<name>@partiful-clone.test`. */
const SEEDED_USER_NAMES = [
  'ada', 'grace', 'alan', 'linus', 'margaret', 'dennis', 'barbara', 'ken', 'radia', 'tim',
  'hedy', 'edsger', 'frances', 'donald', 'katherine', 'john', 'annie', 'guido', 'sophie', 'yukihiro',
]

/** Fills the database with demo data. Safe to run again: existing rows are left alone. */
export async function seedDatabase(db: Database): Promise<void> {
  const passwordHash = await hashPassword(SEEDED_USER_PASSWORD)
  await db.insert(users)
    .values(SEEDED_USER_NAMES.map((name) => ({ email: `${name}@partiful-clone.test`, passwordHash })))
    .onConflictDoNothing({ target: users.email })
}
