import { z } from 'zod'
import { answerSchema, questionSchema } from './questionnaire.ts'
import { guestSchema, guestStatusSchema } from './rsvps.ts'

/** A Guest's answers to an Event's Questionnaire, as its Hosts see them. */
export const questionnaireResponseSchema = z.object({
  guest: guestSchema,
  guestStatus: guestStatusSchema,
  /** In the Questionnaire's order; unanswered questions are left out. */
  answers: z.array(answerSchema),
})

export type QuestionnaireResponse = z.infer<typeof questionnaireResponseSchema>

/** `GET /events/:id/questionnaire-responses`: the Questionnaire's questions, and each Guest's answers, earliest RSVP first. Hosts and Cohosts only. */
export const questionnaireResponsesSchema = z.object({
  questions: z.array(questionSchema),
  responses: z.array(questionnaireResponseSchema),
})

export type QuestionnaireResponses = z.infer<typeof questionnaireResponsesSchema>
