import { readConfig } from './config.ts'
import { createDatabase } from './database.ts'
import { seedDatabase } from './seed.ts'

const { sql, db } = createDatabase(readConfig().databaseUrl)
try {
  await seedDatabase(db)
  console.log('seed data created')
} finally {
  await sql.end()
}
