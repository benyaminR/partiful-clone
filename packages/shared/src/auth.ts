import { z } from 'zod'

/** The shortest password a User may sign up with. */
export const MIN_PASSWORD_LENGTH = 8

/** The longest password a User may sign up with: bcrypt ignores everything past 72 bytes, so this counts bytes. */
export const MAX_PASSWORD_LENGTH = 72

/** Emails are compared trimmed and lower-cased, so one address is one User whatever its case. */
const emailSchema = z.string().trim().toLowerCase().pipe(z.email({ error: 'Enter a valid email address' }))

/** `POST /auth/sign-up`: a new User's email, password and Terms consent. */
export const signUpRequestSchema = z.object({
  email: emailSchema,
  password: z.string()
    .min(MIN_PASSWORD_LENGTH, { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` })
    .refine((password) => utf8Length(password) <= MAX_PASSWORD_LENGTH, { error: 'Password is too long' }),
  acceptedTerms: z.literal(true, { error: 'You must accept the Terms' }),
})

/** How many bytes `text` takes in UTF-8, the encoding bcrypt hashes. */
function utf8Length(text: string): number {
  let length = 0
  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0
    length += codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4
  }
  return length
}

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
export const sessionSchema = z.object({
  accessToken: z.string().min(1),
  refreshToken: z.string().min(1),
  user: sessionUserSchema,
})

export type Session = z.infer<typeof sessionSchema>

/** Every error the API answers with: a machine-readable code and a message a User can read. */
export const apiErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
})

export type ApiError = z.infer<typeof apiErrorSchema>
