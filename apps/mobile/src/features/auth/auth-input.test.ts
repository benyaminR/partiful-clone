import { readLogInInput, readSignUpInput } from './auth-input'

describe('readSignUpInput', () => {
  const filled = { email: ' Ada@Example.com ', password: 'correct-horse', acceptedTerms: true }

  it('gives the sign up request of valid input', () => {
    expect(readSignUpInput(filled)).toEqual({ isValid: true, request: { email: 'ada@example.com', password: 'correct-horse', acceptedTerms: true } })
  })

  it('asks for a valid email', () => {
    expect(readSignUpInput({ ...filled, email: 'ada' })).toEqual({ isValid: false, message: 'Enter a valid email address' })
  })

  it('asks for a password of at least 8 characters', () => {
    expect(readSignUpInput({ ...filled, password: 'short' })).toEqual({ isValid: false, message: 'Password must be at least 8 characters' })
  })

  it('asks for Terms consent', () => {
    expect(readSignUpInput({ ...filled, acceptedTerms: false })).toEqual({ isValid: false, message: 'You must accept the Terms' })
  })
})

describe('readLogInInput', () => {
  it('gives the log in request of valid input', () => {
    expect(readLogInInput({ email: 'ada@example.com', password: 'x' })).toEqual({ isValid: true, request: { email: 'ada@example.com', password: 'x' } })
  })

  it('asks for a password', () => {
    expect(readLogInInput({ email: 'ada@example.com', password: '' })).toEqual({ isValid: false, message: 'Enter your password' })
  })
})
