import { z } from 'zod'

/** What a Questionnaire question asks for: a line of text, a paragraph, one of its choices, or any of its choices. */
export const QUESTION_KINDS = ['Short Answer', 'Long Answer', 'Multiple Choice', 'Checkbox'] as const

export const questionKindSchema = z.enum(QUESTION_KINDS, { error: 'Pick Short Answer, Long Answer, Multiple Choice or Checkbox' })

export type QuestionKind = z.infer<typeof questionKindSchema>

/** The Question Kinds a Guest answers by picking from the question's choices. */
export const CHOICE_QUESTION_KINDS = ['Multiple Choice', 'Checkbox'] as const satisfies readonly QuestionKind[]

/** The most questions a Questionnaire holds. */
export const MAX_QUESTIONS = 20

/** The most choices a Multiple Choice or Checkbox question offers. */
export const MAX_CHOICES = 20

/** Whether a Guest answers a question of `kind` by picking from its choices. */
export const isChoiceQuestionKind = (kind: QuestionKind): boolean => (CHOICE_QUESTION_KINDS as readonly QuestionKind[]).includes(kind)

/** A question as a Host sends it. A question saved before keeps its `id`, and with it the Guests' answers. */
export const questionRequestSchema = z.object({
  id: z.uuid().optional(),
  kind: questionKindSchema,
  prompt: z.string().trim().min(1, { error: 'Write every question' }).max(500, { error: 'A question is too long' }),
  isRequired: z.boolean().default(false),
  choices: z.array(z.string().trim().min(1, { error: 'Fill in every choice' }).max(200, { error: 'A choice is too long' }))
    .max(MAX_CHOICES, { error: `A question offers up to ${MAX_CHOICES} choices` })
    .default([]),
}).superRefine(({ kind, choices }, context) => {
  if (!isChoiceQuestionKind(kind)) {
    if (choices.length > 0) context.addIssue({ code: 'custom', path: ['choices'], message: 'Only Multiple Choice and Checkbox questions have choices' })
    return
  }
  if (choices.length < 2) context.addIssue({ code: 'custom', path: ['choices'], message: 'Give a Multiple Choice or Checkbox question at least 2 choices' })
  else if (new Set(choices).size !== choices.length) context.addIssue({ code: 'custom', path: ['choices'], message: 'Give every choice a different text' })
})

export type QuestionRequest = z.input<typeof questionRequestSchema>

/** `PUT /events/:id/questionnaire`: whether Guests answer the Questionnaire when RSVPing, and its questions in order. */
export const questionnaireRequestSchema = z.object({
  isEnabled: z.boolean(),
  questions: z.array(questionRequestSchema).max(MAX_QUESTIONS, { error: `A Questionnaire holds up to ${MAX_QUESTIONS} questions` }),
})

export type QuestionnaireRequest = z.input<typeof questionnaireRequestSchema>

/** A question of an Event's Questionnaire. */
export const questionSchema = z.object({
  id: z.uuid(),
  kind: questionKindSchema,
  prompt: z.string(),
  isRequired: z.boolean(),
  /** What a Multiple Choice or Checkbox question offers; none for the other kinds. */
  choices: z.array(z.string()),
})

export type Question = z.infer<typeof questionSchema>

/** An Event's Questionnaire: whether it is on, and its questions in the Host's order. */
export const questionnaireSchema = z.object({
  isEnabled: z.boolean(),
  questions: z.array(questionSchema),
})

export type Questionnaire = z.infer<typeof questionnaireSchema>

/** A Guest's answer to a question: the text written or the choice picked, or the choices ticked on a Checkbox question. */
export const answerSchema = z.object({
  questionId: z.uuid(),
  answer: z.union([z.string().max(5000, { error: 'An answer is too long' }), z.array(z.string()).max(MAX_CHOICES)]),
})

export type Answer = z.infer<typeof answerSchema>
