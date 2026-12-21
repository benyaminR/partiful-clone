import { readConfig } from './config.ts'
import { migrateDatabase } from './migrate.ts'

await migrateDatabase(readConfig().databaseUrl)
console.log('migrations applied')
