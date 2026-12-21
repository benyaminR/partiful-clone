import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { sessionResponseSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

/** An email no other test uses, so tests never collide on the unique email. */
const uniqueEmail = () => `user-${randomUUID()}@example.com`

const signUp = (body: object) => app.inject({ method: 'POST', url: '/auth/sign-up', payload: body })

describe('POST /auth/sign-up', () => {
  it('creates a User and starts a session', async () => {
    const email = uniqueEmail()

    const response = await signUp({ email, password: 'correct-horse', acceptedTerms: true })

    expect(response.statusCode).toBe(201)
    const session = sessionResponseSchema.parse(response.json())
    expect(session.user.email).toBe(email)
  })
  it('rejects an email that already belongs to a User, whatever its case', async () => {
    const email = uniqueEmail()
    await signUp({ email, password: 'correct-horse', acceptedTerms: true })

    const response = await signUp({ email: email.toUpperCase(), password: 'another-password', acceptedTerms: true })

    expect(response.statusCode).toBe(409)
    expect(response.json()).toEqual({ error: 'email_taken', message: 'This email is already signed up. Log in instead.' })
  })

  it('rejects an invalid email', async () => {
    const response = await signUp({ email: 'not-an-email', password: 'correct-horse', acceptedTerms: true })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ error: 'invalid_request', message: 'Enter a valid email address' })
  })

  it('rejects a password shorter than 8 characters', async () => {
    const response = await signUp({ email: uniqueEmail(), password: '1234567', acceptedTerms: true })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ error: 'invalid_request', message: 'Password must be at least 8 characters' })
  })

  it('rejects a sign up without Terms consent', async () => {
    const response = await signUp({ email: uniqueEmail(), password: 'correct-horse', acceptedTerms: false })

    expect(response.statusCode).toBe(400)
    expect(response.json()).toEqual({ error: 'invalid_request', message: 'You must accept the Terms' })
  })
})

const logIn = (body: object) => app.inject({ method: 'POST', url: '/auth/log-in', payload: body })

describe('POST /auth/log-in', () => {
  it('starts a session for a User with the right password', async () => {
    const email = uniqueEmail()
    const signedUp = sessionResponseSchema.parse((await signUp({ email, password: 'correct-horse', acceptedTerms: true })).json())

    const response = await logIn({ email, password: 'correct-horse' })

    expect(response.statusCode).toBe(200)
    expect(sessionResponseSchema.parse(response.json()).user).toEqual(signedUp.user)
  })

  it('rejects a bad password', async () => {
    const email = uniqueEmail()
    await signUp({ email, password: 'correct-horse', acceptedTerms: true })

    const response = await logIn({ email, password: 'wrong-horse' })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual({ error: 'invalid_credentials', message: 'Email or password is incorrect' })
  })

  it('rejects an email no User has, with the same answer as a bad password', async () => {
    const response = await logIn({ email: uniqueEmail(), password: 'correct-horse' })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual({ error: 'invalid_credentials', message: 'Email or password is incorrect' })
  })
})

const refresh = (refreshToken: string) => app.inject({ method: 'POST', url: '/auth/refresh', payload: { refreshToken } })

async function signedUpSession() {
  const response = await signUp({ email: uniqueEmail(), password: 'correct-horse', acceptedTerms: true })
  return sessionResponseSchema.parse(response.json())
}

describe('POST /auth/refresh', () => {
  it('renews the session of a refresh token', async () => {
    const session = await signedUpSession()

    const response = await refresh(session.refreshToken)

    expect(response.statusCode).toBe(200)
    const renewed = sessionResponseSchema.parse(response.json())
    expect(renewed.user).toEqual(session.user)
    expect(renewed.refreshToken).not.toBe(session.refreshToken)
  })

  it('rejects a refresh token once it has been used', async () => {
    const session = await signedUpSession()
    await refresh(session.refreshToken)

    const response = await refresh(session.refreshToken)

    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual({ error: 'invalid_refresh_token', message: 'Your session has ended. Log in again.' })
  })

  it('rejects an unknown refresh token', async () => {
    const response = await refresh('not-a-refresh-token')

    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual({ error: 'invalid_refresh_token', message: 'Your session has ended. Log in again.' })
  })
})

describe('POST /auth/log-out', () => {
  it('ends the session, so its refresh token no longer renews it', async () => {
    const session = await signedUpSession()

    const response = await app.inject({ method: 'POST', url: '/auth/log-out', payload: { refreshToken: session.refreshToken } })

    expect(response.statusCode).toBe(204)
    expect((await refresh(session.refreshToken)).statusCode).toBe(401)
  })

  it('leaves the User\'s other sessions running', async () => {
    const email = uniqueEmail()
    const phone = sessionResponseSchema.parse((await signUp({ email, password: 'correct-horse', acceptedTerms: true })).json())
    const tablet = sessionResponseSchema.parse((await logIn({ email, password: 'correct-horse' })).json())

    await app.inject({ method: 'POST', url: '/auth/log-out', payload: { refreshToken: phone.refreshToken } })

    expect((await refresh(tablet.refreshToken)).statusCode).toBe(200)
  })
})

describe('GET /me', () => {
  it('answers with the User the access token belongs to', async () => {
    const session = await signedUpSession()

    const response = await app.inject({ method: 'GET', url: '/me', headers: { authorization: `Bearer ${session.accessToken}` } })

    expect(response.statusCode).toBe(200)
    expect(response.json()).toEqual(session.user)
  })

  it('accepts the access token of a renewed session', async () => {
    const session = await signedUpSession()
    const renewed = sessionResponseSchema.parse((await refresh(session.refreshToken)).json())

    const response = await app.inject({ method: 'GET', url: '/me', headers: { authorization: `Bearer ${renewed.accessToken}` } })

    expect(response.json()).toEqual(session.user)
  })

  it('rejects a request without an access token', async () => {
    const response = await app.inject({ method: 'GET', url: '/me' })

    expect(response.statusCode).toBe(401)
    expect(response.json()).toEqual({ error: 'unauthenticated', message: 'Log in to continue' })
  })

  it('rejects an access token signed with another secret', async () => {
    const session = await signedUpSession()
    const otherApp = buildApp({ sql, accessTokenSecret: 'another-secret' })

    const response = await otherApp.inject({ method: 'GET', url: '/me', headers: { authorization: `Bearer ${session.accessToken}` } })

    expect(response.statusCode).toBe(401)
    await otherApp.close()
  })
})
