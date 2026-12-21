import { logInRequestSchema, signUpRequestSchema, type LogInRequest, type SignUpRequest } from '@partiful-clone/shared'

/** A form checked against the API's contract: the request to send, or the first problem to show. */
export type FormReading<Request> = { isValid: true, request: Request } | { isValid: false, message: string }

export interface SignUpForm { email: string, password: string, acceptedTerms: boolean }
export interface LogInForm { email: string, password: string }

export const readSignUpForm = (form: SignUpForm): FormReading<SignUpRequest> => readForm(signUpRequestSchema, form)

export const readLogInForm = (form: LogInForm): FormReading<LogInRequest> => readForm(logInRequestSchema, form)

/** The part of a zod schema a form reading needs. */
interface FormSchema<Request> {
  safeParse(input: unknown): { success: true, data: Request } | { success: false, error: { issues: { message: string }[] } }
}

function readForm<Request>(schema: FormSchema<Request>, form: unknown): FormReading<Request> {
  const parsed = schema.safeParse(form)
  return parsed.success
    ? { isValid: true, request: parsed.data }
    : { isValid: false, message: parsed.error.issues[0]?.message ?? 'Check the form' }
}
