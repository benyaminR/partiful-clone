import type { Database } from './database.ts'
import { hashPassword } from './passwords.ts'
import { seedDiscovery } from './seed-discovery.ts'
import { users } from './schema.ts'

/** Every seeded User logs in with this password. Documented in README.md and .env.example. */
const SEEDED_USER_PASSWORD = 'partiful-test'

/**
 * Seeded Users log in as `<name>@partiful-clone.test` with their profile already set up. The first
 * few have a (fictional, 555) phone number, so contact matching has someone to find.
 */
const SEEDED_USERS: { name: string, lastName: string, phone?: string }[] = [
  { name: 'ada', lastName: 'Lovelace', phone: '+12125550101' },
  { name: 'grace', lastName: 'Hopper', phone: '+12125550102' },
  { name: 'alan', lastName: 'Turing', phone: '+12125550103' },
  { name: 'linus', lastName: 'Torvalds', phone: '+12125550104' },
  { name: 'margaret', lastName: 'Hamilton', phone: '+12125550105' },
  { name: 'dennis', lastName: 'Ritchie' },
  { name: 'barbara', lastName: 'Liskov' },
  { name: 'ken', lastName: 'Thompson' },
  { name: 'radia', lastName: 'Perlman' },
  { name: 'tim', lastName: 'Berners-Lee' },
  { name: 'hedy', lastName: 'Lamarr' },
  { name: 'edsger', lastName: 'Dijkstra' },
  { name: 'frances', lastName: 'Allen' },
  { name: 'donald', lastName: 'Knuth' },
  { name: 'katherine', lastName: 'Johnson' },
  { name: 'john', lastName: 'McCarthy' },
  { name: 'annie', lastName: 'Easley' },
  { name: 'guido', lastName: 'van Rossum' },
  { name: 'sophie', lastName: 'Wilson' },
  { name: 'yukihiro', lastName: 'Matsumoto' },
]

const emailOf = (name: string) => `${name}@partiful-clone.test`

/** Fills the database with demo data. Safe to run again: existing rows are left alone. */
export async function seedDatabase(db: Database): Promise<void> {
  const passwordHash = await hashPassword(SEEDED_USER_PASSWORD)
  await db.insert(users)
    .values(SEEDED_USERS.map(({ name, lastName, phone }) => ({
      email: emailOf(name),
      passwordHash,
      firstName: name[0]?.toUpperCase() + name.slice(1),
      lastName,
      phoneE164: phone,
    })))
    .onConflictDoNothing({ target: users.email })
  await seedDiscovery(db, SEEDED_USERS.map(({ name }) => emailOf(name)))
}
