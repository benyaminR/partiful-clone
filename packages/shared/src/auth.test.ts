import { describe, expect, it } from 'vitest'
import { logInRequestSchema, refreshRequestSchema, sessionSchema, signUpRequestSchema } from './auth.ts'

describe('signUpRequestSchema', () => {
  const valid = { email: 'ada@example.com', password: 'correct-horse', acceptedTerms: true }

  it('accepts an email, a password of at least 8 characters and accepted Terms', () => {
    expect(signUpRequestSchema.parse(valid)).toEqual(valid)
  })

  it('accepts a password of exactly 8 characters', () => {
    expect(signUpRequestSchema.safeParse({ ...valid, password: '12345678' }).success).toBe(true)
  })

  it('trims and lower-cases the email so it is unique regardless of case', () => {
    expect(signUpRequestSchema.parse({ ...valid, email: '  Ada@Example.COM ' }).email).toBe('ada@example.com')
  })

  it('rejects an invalid email', () => {
    expect(signUpRequestSchema.safeParse({ ...valid, email: 'not-an-email' }).success).toBe(false)
  })

  it('rejects a password shorter than 8 characters', () => {
    expect(signUpRequestSchema.safeParse({ ...valid, password: '1234567' }).success).toBe(false)
  })

  it('rejects a password longer than bcrypt reads, counted in bytes', () => {
    expect(signUpRequestSchema.safeParse({ ...valid, password: 'a'.repeat(72) }).success).toBe(true)
    expect(signUpRequestSchema.safeParse({ ...valid, password: 'a'.repeat(73) }).success).toBe(false)
    expect(signUpRequestSchema.safeParse({ ...valid, password: 'é'.repeat(37) }).success).toBe(false)
  })

  it('rejects a sign up without Terms consent', () => {
    expect(signUpRequestSchema.safeParse({ ...valid, acceptedTerms: false }).success).toBe(false)
    expect(signUpRequestSchema.safeParse({ email: valid.email, password: valid.password }).success).toBe(false)
  })
})

describe('logInRequestSchema', () => {
  it('accepts an email and any non-empty password', () => {
    expect(logInRequestSchema.parse({ email: 'Ada@example.com', password: 'x' })).toEqual({ email: 'ada@example.com', password: 'x' })
  })

  it('rejects an empty password', () => {
    expect(logInRequestSchema.safeParse({ email: 'ada@example.com', password: '' }).success).toBe(false)
  })
})

describe('refreshRequestSchema', () => {
  it('requires a refresh token', () => {
    expect(refreshRequestSchema.safeParse({ refreshToken: 'abc' }).success).toBe(true)
    expect(refreshRequestSchema.safeParse({}).success).toBe(false)
  })
})

describe('sessionSchema', () => {
  it('accepts tokens and the signed-in User', () => {
    const session = {
      accessToken: 'a',
      refreshToken: 'r',
      user: { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', email: 'ada@example.com' },
    }
    expect(sessionSchema.parse(session)).toEqual(session)
  })

  it('rejects a session without a refresh token', () => {
    expect(sessionSchema.safeParse({ accessToken: 'a', user: { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', email: 'ada@example.com' } }).success).toBe(false)
  })
})
