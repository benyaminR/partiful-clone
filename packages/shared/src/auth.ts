import { z } from 'zod'

/** The shortest password a User may sign up with. */
export const MIN_PASSWORD_LENGTH = 8

/** Emails are compared trimmed and lower-cased, so one address is one User whatever its case. */
const emailSchema = z.string().trim().toLowerCase().pipe(z.email({ error: 'Enter a valid email address' }))

/** `POST /auth/sign-up`: a new User's email, password and Terms consent. */
export const signUpRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(MIN_PASSWORD_LENGTH, { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` }),
  acceptedTerms: z.literal(true, { error: 'You must accept the Terms' }),
})

export type SignUpRequest = z.infer<typeof signUpRequestSchema>

/** `POST /auth/log-in`: a returning User's credentials. */
export const logInRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, { error: 'Enter your password' }),
})

export type LogInRequest = z.infer<typeof logInRequestSchema>

/** `POST /auth/refresh` and `POST /auth/log-out`: the refresh token of the session. */
export const refreshRequestSchema = z.object({
  refreshToken: z.string().min(1),
})

export type RefreshRequest = z.infer<typeof refreshRequestSchema>

/** The signed-in User as the session knows them. */
export const sessionUserSchema = z.object({
  id: z.uuid(),
  email: z.email(),
})

export type SessionUser = z.infer<typeof sessionUserSchema>

/** A session: a short-lived access token, the refresh token that renews it, and its User. */
export const sessionResponseSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  user: sessionUserSchema,
})

export type SessionResponse = z.infer<typeof sessionResponseSchema>

/** Every error the API answers with: a machine-readable code and a message a User can read. */
export const errorResponseSchema = z.object({
  error: z.string(),
  message: z.string(),
})

export type ErrorResponse = z.infer<typeof errorResponseSchema>
