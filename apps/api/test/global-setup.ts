// Every test run gets its own database on the shared compose Postgres, so several worktrees can
// run the suite at the same time. It is created and migrated here and dropped when the run ends.
import { randomBytes } from 'node:crypto'
import type { TestProject } from 'vitest/node'
import { readConfig } from '../src/config.ts'
import { createDatabase } from '../src/database.ts'
import { migrateDatabase } from '../src/migrate.ts'

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string
  }
}

export default async function setUpTestDatabase(project: TestProject): Promise<() => Promise<void>> {
  const serverUrl = readConfig().databaseUrl
  const databaseName = `test_${Date.now()}_${randomBytes(4).toString('hex')}`
  const databaseUrl = withDatabaseName(serverUrl, databaseName)

  const admin = createDatabase(serverUrl)
  await admin.sql.unsafe(`create database "${databaseName}"`)
  await migrateDatabase(databaseUrl)
  project.provide('databaseUrl', databaseUrl)

  return async () => {
    await admin.sql.unsafe(`drop database if exists "${databaseName}" with (force)`)
    await admin.sql.end()
  }
}

function withDatabaseName(serverUrl: string, databaseName: string): string {
  const url = new URL(serverUrl)
  url.pathname = `/${databaseName}`
  return url.toString()
}
