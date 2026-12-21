import {
  CHOICE_QUESTION_KINDS, questionnaireRequestSchema, type Questionnaire, type QuestionKind, type QuestionnaireRequest,
} from '@partiful-clone/shared'
import type { InputReading } from '@/features/auth/auth-input'

/** What a question's row in the Questionnaire builder holds. A question saved before keeps its `id`. */
export interface QuestionInput {
  id?: string
  kind: QuestionKind
  prompt: string
  isRequired: boolean
  /** One entry per choice field of a Multiple Choice or Checkbox question; none for the other kinds. */
  choices: string[]
}

/** What the Questionnaire screen holds: the on/off toggle, and the questions in the builder's order. */
export interface QuestionnaireInput {
  isEnabled: boolean
  questions: QuestionInput[]
}

/** The builder filled with the Event's Questionnaire, so a Host can change it. */
export const toQuestionnaireInput = ({ isEnabled, questions }: Questionnaire): QuestionnaireInput =>
  ({ isEnabled, questions: questions.map(({ id, kind, prompt, isRequired, choices }) => ({ id, kind, prompt, isRequired, choices })) })

/** The Questionnaire with a blank, optional Short Answer question added last. */
export const addQuestion = (input: QuestionnaireInput): QuestionnaireInput =>
  ({ ...input, questions: [...input.questions, { kind: 'Short Answer', prompt: '', isRequired: false, choices: [] }] })

const isChoiceQuestionKind = (kind: QuestionKind): boolean => (CHOICE_QUESTION_KINDS as readonly QuestionKind[]).includes(kind)

/** The question turned into `kind`: a question that now offers choices keeps its own, or starts with two blank ones; any other has none. */
export function changeQuestionKind(question: QuestionInput, kind: QuestionKind): QuestionInput {
  if (!isChoiceQuestionKind(kind)) return { ...question, kind, choices: [] }
  return { ...question, kind, choices: question.choices.length > 0 ? question.choices : ['', ''] }
}

/** The builder checked against the API's contract: the request to send, or the first problem to show. */
export function readQuestionnaireInput(input: QuestionnaireInput): InputReading<QuestionnaireRequest> {
  const parsed = questionnaireRequestSchema.safeParse(input)
  if (!parsed.success) return { isValid: false, message: parsed.error.issues[0]?.message ?? 'Check your questions' }
  return { isValid: true, request: parsed.data }
}
