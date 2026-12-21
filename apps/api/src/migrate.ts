import { fileURLToPath } from 'node:url'
import { migrate } from 'drizzle-orm/postgres-js/migrator'
import { createDatabase } from './database.ts'

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../drizzle', import.meta.url))

/** Applies every pending migration in ./drizzle to the database at `databaseUrl`. */
export async function migrateDatabase(databaseUrl: string): Promise<void> {
  const { sql, db } = createDatabase(databaseUrl)
  try {
    await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER })
  } finally {
    await sql.end()
  }
}
