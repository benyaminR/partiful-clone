import { addQuestion, changeQuestionKind, readQuestionnaireInput, toQuestionnaireInput, type QuestionnaireInput } from './questionnaire-input'

const questionId = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

describe('toQuestionnaireInput', () => {
  it('fills the builder with the Event\'s Questionnaire', () => {
    const questionnaire = {
      isEnabled: true,
      questions: [{ id: questionId, kind: 'Multiple Choice' as const, prompt: 'Main course', isRequired: true, choices: ['Fish', 'Pasta'] }],
    }

    expect(toQuestionnaireInput(questionnaire)).toEqual({
      isEnabled: true,
      questions: [{ id: questionId, kind: 'Multiple Choice', prompt: 'Main course', isRequired: true, choices: ['Fish', 'Pasta'] }],
    })
  })
})

describe('addQuestion', () => {
  it('adds a blank, optional Short Answer question last', () => {
    const input: QuestionnaireInput = { isEnabled: true, questions: [{ kind: 'Long Answer', prompt: 'About you', isRequired: false, choices: [] }] }

    expect(addQuestion(input).questions).toEqual([
      { kind: 'Long Answer', prompt: 'About you', isRequired: false, choices: [] },
      { kind: 'Short Answer', prompt: '', isRequired: false, choices: [] },
    ])
  })
})

describe('changeQuestionKind', () => {
  it('gives a question turned Multiple Choice two blank choices to fill in', () => {
    expect(changeQuestionKind({ kind: 'Short Answer', prompt: 'Main course', isRequired: false, choices: [] }, 'Multiple Choice'))
      .toEqual({ kind: 'Multiple Choice', prompt: 'Main course', isRequired: false, choices: ['', ''] })
  })

  it('keeps the choices of a Multiple Choice question turned Checkbox', () => {
    expect(changeQuestionKind({ kind: 'Multiple Choice', prompt: 'Days', isRequired: false, choices: ['Fri', 'Sat'] }, 'Checkbox'))
      .toEqual({ kind: 'Checkbox', prompt: 'Days', isRequired: false, choices: ['Fri', 'Sat'] })
  })

  it('drops the choices of a question turned Long Answer', () => {
    expect(changeQuestionKind({ kind: 'Checkbox', prompt: 'Days', isRequired: true, choices: ['Fri', 'Sat'] }, 'Long Answer'))
      .toEqual({ kind: 'Long Answer', prompt: 'Days', isRequired: true, choices: [] })
  })
})

describe('readQuestionnaireInput', () => {
  it('sends the questions in the builder\'s order, keeping saved questions\' ids', () => {
    const input: QuestionnaireInput = {
      isEnabled: true,
      questions: [
        { kind: 'Short Answer', prompt: ' Any allergies? ', isRequired: true, choices: [] },
        { id: questionId, kind: 'Checkbox', prompt: 'Days', isRequired: false, choices: ['Fri', 'Sat'] },
      ],
    }

    expect(readQuestionnaireInput(input)).toEqual({
      isValid: true,
      request: {
        isEnabled: true,
        questions: [
          { kind: 'Short Answer', prompt: 'Any allergies?', isRequired: true, choices: [] },
          { id: questionId, kind: 'Checkbox', prompt: 'Days', isRequired: false, choices: ['Fri', 'Sat'] },
        ],
      },
    })
  })

  it('shows the first problem the API would find', () => {
    const input: QuestionnaireInput = { isEnabled: true, questions: [{ kind: 'Multiple Choice', prompt: 'Main course', isRequired: false, choices: ['Fish', ''] }] }

    expect(readQuestionnaireInput(input)).toEqual({ isValid: false, message: 'Fill in every choice' })
  })
})
