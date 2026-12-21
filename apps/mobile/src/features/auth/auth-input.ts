import { logInRequestSchema, signUpRequestSchema, type LogInRequest, type SignUpRequest } from '@partiful-clone/shared'

/** Input checked against the API's contract: the request to send, or the first problem to show. */
export type InputReading<Request> = { isValid: true, request: Request } | { isValid: false, message: string }

export interface SignUpInput { email: string, password: string, acceptedTerms: boolean }
export interface LogInInput { email: string, password: string }

export const readSignUpInput = (input: SignUpInput): InputReading<SignUpRequest> => readInput(signUpRequestSchema, input)

export const readLogInInput = (input: LogInInput): InputReading<LogInRequest> => readInput(logInRequestSchema, input)

/** The part of a zod schema reading input needs. */
interface InputSchema<Request> {
  safeParse(input: unknown): { success: true, data: Request } | { success: false, error: { issues: { message: string }[] } }
}

export function readInput<Request>(schema: InputSchema<Request>, input: unknown): InputReading<Request> {
  const parsed = schema.safeParse(input)
  return parsed.success
    ? { isValid: true, request: parsed.data }
    : { isValid: false, message: parsed.error.issues[0]?.message ?? 'Check your details' }
}
