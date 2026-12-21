import { drizzle } from 'drizzle-orm/postgres-js'
import postgres from 'postgres'
import * as schema from './schema.ts'

export type Sql = postgres.Sql
export type Database = ReturnType<typeof createDatabase>['db']

/** A connection pool and its Drizzle handle. Close it with `sql.end()`. */
export function createDatabase(databaseUrl: string, { connectTimeoutSeconds = 5 } = {}) {
  const sql = postgres(databaseUrl, { connect_timeout: connectTimeoutSeconds, onnotice: () => {} })
  return { sql, db: drizzle(sql, { schema }) }
}

/** Whether the database answers a trivial query. */
export async function isDatabaseReachable(sql: Sql): Promise<boolean> {
  try {
    await sql`select 1`
    return true
  } catch {
    return false
  }
}
