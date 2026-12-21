import { defineConfig } from 'drizzle-kit'
import { readConfig } from './src/config.ts'

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/schema.ts',
  out: './drizzle',
  dbCredentials: { url: readConfig().databaseUrl },
})
