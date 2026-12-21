import { describe, expect, it } from 'vitest'
import { questionnaireResponsesSchema } from './questionnaire-responses.ts'
import { QUESTION_KINDS, answerSchema, questionnaireRequestSchema } from './questionnaire.ts'

describe('QUESTION_KINDS', () => {
  it('lists Short Answer, Long Answer, Multiple Choice and Checkbox', () => {
    expect(QUESTION_KINDS).toEqual(['Short Answer', 'Long Answer', 'Multiple Choice', 'Checkbox'])
  })
})

describe('questionnaireRequestSchema', () => {
  it('accepts a Questionnaire of questions in the Host\'s order, trimming prompts and choices', () => {
    const request = {
      isEnabled: true,
      questions: [
        { kind: 'Short Answer', prompt: '  Any allergies? ', isRequired: true },
        { kind: 'Multiple Choice', prompt: 'Main course', isRequired: false, choices: [' Fish', 'Pasta '] },
      ],
    }

    expect(questionnaireRequestSchema.parse(request)).toEqual({
      isEnabled: true,
      questions: [
        { kind: 'Short Answer', prompt: 'Any allergies?', isRequired: true, choices: [] },
        { kind: 'Multiple Choice', prompt: 'Main course', isRequired: false, choices: ['Fish', 'Pasta'] },
      ],
    })
  })

  it('keeps the id of a question the Host already saved', () => {
    const id = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'
    const request = { isEnabled: false, questions: [{ id, kind: 'Long Answer', prompt: 'Tell us about yourself', isRequired: false }] }

    expect(questionnaireRequestSchema.parse(request).questions[0]?.id).toBe(id)
  })

  it('rejects a question with a blank prompt', () => {
    const request = { isEnabled: true, questions: [{ kind: 'Short Answer', prompt: '  ', isRequired: false }] }

    expect(questionnaireRequestSchema.safeParse(request).error?.issues[0]?.message).toBe('Write every question')
  })

  it('rejects a question of a kind that is not a Question Kind', () => {
    const request = { isEnabled: true, questions: [{ kind: 'Rating', prompt: 'How excited are you?', isRequired: false }] }

    expect(questionnaireRequestSchema.safeParse(request).error?.issues[0]?.message).toBe('Pick Short Answer, Long Answer, Multiple Choice or Checkbox')
  })

  it.each(['Multiple Choice', 'Checkbox'])('rejects a %s question with fewer than 2 choices', (kind) => {
    const request = { isEnabled: true, questions: [{ kind, prompt: 'Main course', isRequired: false, choices: ['Fish'] }] }

    expect(questionnaireRequestSchema.safeParse(request).error?.issues[0]?.message).toBe('Give a Multiple Choice or Checkbox question at least 2 choices')
  })

  it('rejects a blank choice', () => {
    const request = { isEnabled: true, questions: [{ kind: 'Checkbox', prompt: 'Which days?', isRequired: false, choices: ['Fri', ' '] }] }

    expect(questionnaireRequestSchema.safeParse(request).error?.issues[0]?.message).toBe('Fill in every choice')
  })

  it('rejects the same choice twice', () => {
    const request = { isEnabled: true, questions: [{ kind: 'Checkbox', prompt: 'Which days?', isRequired: false, choices: ['Fri', 'Fri'] }] }

    expect(questionnaireRequestSchema.safeParse(request).error?.issues[0]?.message).toBe('Give every choice a different text')
  })

  it.each(['Short Answer', 'Long Answer'])('rejects choices on a %s question', (kind) => {
    const request = { isEnabled: true, questions: [{ kind, prompt: 'Any allergies?', isRequired: false, choices: ['Yes', 'No'] }] }

    expect(questionnaireRequestSchema.safeParse(request).error?.issues[0]?.message).toBe('Only Multiple Choice and Checkbox questions have choices')
  })
})

describe('answerSchema', () => {
  const questionId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

  it('accepts a written or picked answer', () => {
    expect(answerSchema.parse({ questionId, answer: 'Peanuts' })).toEqual({ questionId, answer: 'Peanuts' })
  })

  it('accepts the choices ticked on a Checkbox question', () => {
    expect(answerSchema.parse({ questionId, answer: ['Fri', 'Sat'] })).toEqual({ questionId, answer: ['Fri', 'Sat'] })
  })
})

describe('questionnaireResponsesSchema', () => {
  it('accepts each Guest\'s answers with their Guest Status', () => {
    const questionId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'
    const responses = {
      questions: [{ id: questionId, kind: 'Checkbox', prompt: 'Which days?', isRequired: true, choices: ['Fri', 'Sat'] }],
      responses: [{ guest: { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' }, guestStatus: 'Going', answers: [{ questionId, answer: ['Sat'] }] }],
    }

    expect(questionnaireResponsesSchema.parse(responses)).toEqual(responses)
  })
})
