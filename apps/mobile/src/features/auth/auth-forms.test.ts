import { readLogInForm, readSignUpForm } from './auth-forms'

describe('readSignUpForm', () => {
  const filled = { email: ' Ada@Example.com ', password: 'correct-horse', acceptedTerms: true }

  it('gives the sign up request of a valid form', () => {
    expect(readSignUpForm(filled)).toEqual({ isValid: true, request: { email: 'ada@example.com', password: 'correct-horse', acceptedTerms: true } })
  })

  it('asks for a valid email', () => {
    expect(readSignUpForm({ ...filled, email: 'ada' })).toEqual({ isValid: false, message: 'Enter a valid email address' })
  })

  it('asks for a password of at least 8 characters', () => {
    expect(readSignUpForm({ ...filled, password: 'short' })).toEqual({ isValid: false, message: 'Password must be at least 8 characters' })
  })

  it('asks for Terms consent', () => {
    expect(readSignUpForm({ ...filled, acceptedTerms: false })).toEqual({ isValid: false, message: 'You must accept the Terms' })
  })
})

describe('readLogInForm', () => {
  it('gives the log in request of a valid form', () => {
    expect(readLogInForm({ email: 'ada@example.com', password: 'x' })).toEqual({ isValid: true, request: { email: 'ada@example.com', password: 'x' } })
  })

  it('asks for a password', () => {
    expect(readLogInForm({ email: 'ada@example.com', password: '' })).toEqual({ isValid: false, message: 'Enter your password' })
  })
})
