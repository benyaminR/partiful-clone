import { afterAll, describe, expect, inject, it } from 'vitest'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { seedDatabase } from './seed.ts'

const { sql, db } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

describe('seedDatabase', () => {
  it('creates test Users who log in with the documented credentials', async () => {
    await seedDatabase(db)

    for (const email of ['ada@partiful-clone.test', 'grace@partiful-clone.test']) {
      const answer = await app.inject({ method: 'POST', url: '/auth/log-in', payload: { email, password: 'partiful-test' } })
      expect(answer.statusCode).toBe(200)
    }
  })

  it('can run again over an already seeded database', async () => {
    await seedDatabase(db)

    await expect(seedDatabase(db)).resolves.toBeUndefined()
  })
})

describe('seedDatabase profiles', () => {
  it('gives test Users a set-up profile, some with a phone number for contact matching', async () => {
    await seedDatabase(db)

    const logIn = await app.inject({ method: 'POST', url: '/auth/log-in', payload: { email: 'ada@partiful-clone.test', password: 'partiful-test' } })
    const profile = await app.inject({ method: 'GET', url: '/me/profile', headers: { authorization: `Bearer ${logIn.json().accessToken}` } })

    expect(profile.json()).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace', phone: '+12125550101' })
  })
})
