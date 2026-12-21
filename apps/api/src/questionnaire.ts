import { and, asc, eq, notInArray } from 'drizzle-orm'
import type { z } from 'zod'
import type { Answer, Question, Questionnaire, QuestionnaireResponse, QuestionnaireResponses, questionnaireRequestSchema } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { displayNameOf } from './guests.ts'
import type { Transaction } from './notifications.ts'
import { events, guests, questionnaireAnswers, questionnaireQuestions, users } from './schema.ts'

/** The Event's Questionnaire: whether it is on, and its questions in the Host's order. */
export async function readQuestionnaire(db: Database, eventId: string): Promise<Questionnaire> {
  const [event] = await db.select({ isQuestionnaireEnabled: events.isQuestionnaireEnabled }).from(events).where(eq(events.id, eventId))
  const questions = await db.select({
    id: questionnaireQuestions.id,
    kind: questionnaireQuestions.kind,
    prompt: questionnaireQuestions.prompt,
    isRequired: questionnaireQuestions.isRequired,
    choices: questionnaireQuestions.choices,
  }).from(questionnaireQuestions).where(eq(questionnaireQuestions.eventId, eventId)).orderBy(asc(questionnaireQuestions.position))
  return { isEnabled: event?.isQuestionnaireEnabled ?? false, questions }
}

/**
 * Replaces the Event's Questionnaire with `request`, in its order. A question sent with the id of one of the Event's
 * questions keeps that id and the Guests' answers it can still take; a question left out goes, with its answers.
 */
export async function saveQuestionnaire(db: Database, eventId: string, { isEnabled, questions }: z.output<typeof questionnaireRequestSchema>): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.update(events).set({ isQuestionnaireEnabled: isEnabled }).where(eq(events.id, eventId))
    const saved = await tx.select({ id: questionnaireQuestions.id }).from(questionnaireQuestions).where(eq(questionnaireQuestions.eventId, eventId))
    const savedIds = new Set(saved.map(({ id }) => id))
    const keptIds = questions.flatMap(({ id }) => (id !== undefined && savedIds.has(id) ? [id] : []))
    await tx.delete(questionnaireQuestions).where(and(
      eq(questionnaireQuestions.eventId, eventId),
      keptIds.length === 0 ? undefined : notInArray(questionnaireQuestions.id, keptIds),
    ))
    for (const [position, { id, kind, prompt, isRequired, choices }] of questions.entries()) {
      const question = { kind, prompt, isRequired, choices, position }
      if (id !== undefined && savedIds.has(id)) {
        await tx.update(questionnaireQuestions).set(question).where(eq(questionnaireQuestions.id, id))
        await dropUnfitAnswers(tx, { id, kind, prompt, isRequired, choices })
      } else {
        await tx.insert(questionnaireQuestions).values({ ...question, eventId })
      }
    }
  })
}

/**
 * Fits the Guests' answers to `question` after a Host changes its kind or choices: a Checkbox answer keeps the ticked choices
 * still offered, and an answer the question can no longer take goes.
 */
async function dropUnfitAnswers(tx: Transaction, question: Question): Promise<void> {
  const answers = await tx.select({ guestId: questionnaireAnswers.guestId, answer: questionnaireAnswers.answer })
    .from(questionnaireAnswers).where(eq(questionnaireAnswers.questionId, question.id))
  for (const { guestId, answer } of answers) {
    const stillOffered = Array.isArray(answer) ? answer.filter((choice) => question.choices.includes(choice)) : answer
    const fitted = toAnswer(question, stillOffered)
    const byGuest = and(eq(questionnaireAnswers.guestId, guestId), eq(questionnaireAnswers.questionId, question.id))
    if (fitted === undefined || fitted === 'Not a choice') await tx.delete(questionnaireAnswers).where(byGuest)
    else if (JSON.stringify(fitted) !== JSON.stringify(answer)) await tx.update(questionnaireAnswers).set({ answer: fitted }).where(byGuest)
  }
}

/**
 * What became of a Guest's answers to a Questionnaire: kept (trimmed, blank ones left out, in the Questionnaire's order),
 * or turned away because they answer a question it does not ask, give an answer the question can't take, or leave a
 * required question unanswered.
 */
export type AnswersReading =
  | { kind: 'Answered', answers: Answer[] }
  | { kind: 'Unknown question' }
  | { kind: 'Not a choice' }
  | { kind: 'Incomplete' }

/** Checks a Guest's answers against the Questionnaire's questions. */
export function checkAnswers(questions: Question[], answers: Answer[]): AnswersReading {
  const answerOf = new Map(answers.map(({ questionId, answer }) => [questionId, answer]))
  if (answers.some(({ questionId }) => !questions.some(({ id }) => id === questionId))) return { kind: 'Unknown question' }

  const kept: Answer[] = []
  for (const question of questions) {
    const answer = toAnswer(question, answerOf.get(question.id))
    if (answer === 'Not a choice') return { kind: 'Not a choice' }
    if (answer === undefined) {
      if (question.isRequired) return { kind: 'Incomplete' }
      continue
    }
    kept.push({ questionId: question.id, answer })
  }
  return { kind: 'Answered', answers: kept }
}

/** The answer to keep for `question`: trimmed, `undefined` when blank, or `'Not a choice'` when the question can't take it. */
function toAnswer({ kind, choices }: Question, answer: Answer['answer'] | undefined): Answer['answer'] | undefined | 'Not a choice' {
  if (answer === undefined) return undefined
  if (kind === 'Checkbox') {
    if (!Array.isArray(answer) || answer.some((choice) => !choices.includes(choice))) return 'Not a choice'
    const ticked = choices.filter((choice) => answer.includes(choice))
    return ticked.length === 0 ? undefined : ticked
  }
  if (Array.isArray(answer)) return 'Not a choice'
  const text = answer.trim()
  if (text === '') return undefined
  if (kind === 'Multiple Choice' && !choices.includes(text)) return 'Not a choice'
  return text
}

/** Replaces the Guest's answers to the Questionnaire with `answers`. Run it in the transaction that records their RSVP. */
export async function replaceAnswers(tx: Transaction, guestId: string, answers: Answer[]): Promise<void> {
  await tx.delete(questionnaireAnswers).where(eq(questionnaireAnswers.guestId, guestId))
  if (answers.length > 0) await tx.insert(questionnaireAnswers).values(answers.map(({ questionId, answer }) => ({ guestId, questionId, answer })))
}

/** The User's answers to the Event's Questionnaire, in its order; none when they are not a Guest. */
export async function readViewerAnswers(db: Database, eventId: string, userId: string): Promise<Answer[]> {
  return db.select({ questionId: questionnaireAnswers.questionId, answer: questionnaireAnswers.answer })
    .from(questionnaireAnswers)
    .innerJoin(guests, eq(guests.id, questionnaireAnswers.guestId))
    .innerJoin(questionnaireQuestions, eq(questionnaireQuestions.id, questionnaireAnswers.questionId))
    .where(and(eq(guests.eventId, eventId), eq(guests.userId, userId)))
    .orderBy(asc(questionnaireQuestions.position))
}

/** The Questionnaire's questions and each Guest's answers to them, earliest RSVP first, leaving out Guests who answered nothing. */
export async function readQuestionnaireResponses(db: Database, eventId: string): Promise<QuestionnaireResponses> {
  const { questions } = await readQuestionnaire(db, eventId)
  const rows = await db.select({
    userId: users.id,
    email: users.email,
    guestStatus: guests.status,
    questionId: questionnaireAnswers.questionId,
    answer: questionnaireAnswers.answer,
  })
    .from(questionnaireAnswers)
    .innerJoin(guests, eq(guests.id, questionnaireAnswers.guestId))
    .innerJoin(users, eq(users.id, guests.userId))
    .innerJoin(questionnaireQuestions, eq(questionnaireQuestions.id, questionnaireAnswers.questionId))
    .where(eq(guests.eventId, eventId))
    .orderBy(asc(guests.createdAt), asc(guests.id), asc(questionnaireQuestions.position))

  const responses = new Map<string, QuestionnaireResponse>()
  for (const { userId, email, guestStatus, questionId, answer } of rows) {
    const response = responses.get(userId) ?? { guest: { id: userId, displayName: displayNameOf(email) }, guestStatus, answers: [] }
    response.answers.push({ questionId, answer })
    responses.set(userId, response)
  }
  return { questions, responses: [...responses.values()] }
}

/** The responses as CSV (RFC 4180): a header row, then a row per Guest with their Guest Status and a column per question. */
export function toQuestionnaireCsv({ questions, responses }: QuestionnaireResponses): string {
  const rows = [
    ['Guest', 'Guest Status', ...questions.map(({ prompt }) => prompt)],
    ...responses.map(({ guest, guestStatus, answers }) => {
      const answerOf = new Map(answers.map(({ questionId, answer }) => [questionId, answer]))
      return [guest.displayName, guestStatus, ...questions.map(({ id }) => {
        const answer = answerOf.get(id) ?? ''
        return Array.isArray(answer) ? answer.join('; ') : answer
      })]
    }),
  ]
  return rows.map((row) => row.map(toCsvField).join(',')).join('\r\n') + '\r\n'
}

/** A CSV field: quoted when it holds a comma, quote or line break, and kept from starting a spreadsheet formula. */
function toCsvField(text: string): string {
  const field = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\r\n]/.test(field) ? `"${field.replaceAll('"', '""')}"` : field
}
