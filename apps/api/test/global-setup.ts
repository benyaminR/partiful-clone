// Every test run gets its own database on the shared compose Postgres and its own bucket on the
// shared object storage, so several worktrees can run the suite at the same time. Both are created
// here and dropped when the run ends.
import { randomBytes } from 'node:crypto'
import type { TestProject } from 'vitest/node'
import { readConfig } from '../src/config.ts'
import { createDatabase } from '../src/database.ts'
import { migrateDatabase } from '../src/migrate.ts'
import { dropBucket, ensureBucket, type ObjectStorageSettings } from '../src/object-storage.ts'

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string
    objectStorage: ObjectStorageSettings
  }
}

export default async function setUpTestDatabase(project: TestProject): Promise<() => Promise<void>> {
  const config = readConfig()
  const serverUrl = config.databaseUrl
  const runName = `test_${Date.now()}_${randomBytes(4).toString('hex')}`
  const databaseName = runName
  const databaseUrl = withDatabaseName(serverUrl, databaseName)

  const admin = createDatabase(serverUrl)
  await admin.sql.unsafe(`create database "${databaseName}"`)
  await migrateDatabase(databaseUrl)
  project.provide('databaseUrl', databaseUrl)

  // Bucket names allow lower-case letters, digits and hyphens only.
  const objectStorage = { ...config.objectStorage, bucket: runName.replaceAll('_', '-') }
  await ensureBucket(objectStorage)
  project.provide('objectStorage', objectStorage)

  return async () => {
    await dropBucket(objectStorage)
    await admin.sql.unsafe(`drop database if exists "${databaseName}" with (force)`)
    await admin.sql.end()
  }
}

function withDatabaseName(serverUrl: string, databaseName: string): string {
  const url = new URL(serverUrl)
  url.pathname = `/${databaseName}`
  return url.toString()
}
