import { buildApp } from './app.ts'
import { readConfig } from './config.ts'
import { createDatabase } from './database.ts'
import { ensureBucket } from './object-storage.ts'

const config = readConfig()
await ensureBucket(config.objectStorage)
const { sql } = createDatabase(config.databaseUrl)
const app = buildApp({ sql }, { logger: true })

app.addHook('onClose', async () => { await sql.end() })
await app.listen({ port: config.port, host: '0.0.0.0' })
