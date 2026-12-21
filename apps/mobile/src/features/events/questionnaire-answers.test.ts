import type { Question } from '@partiful-clone/shared'
import { asksQuestionnaire, formatAnswer, isQuestionnaireComplete, toggleChoice } from './questionnaire-answers'

const allergies: Question = { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', kind: 'Short Answer', prompt: 'Any allergies?', isRequired: true, choices: [] }
const days: Question = { id: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', kind: 'Checkbox', prompt: 'Which days?', isRequired: false, choices: ['Fri', 'Sat', 'Sun'] }

describe('asksQuestionnaire', () => {
  const questionnaire = { isEnabled: true, questions: [allergies] }

  it.each(['Going', 'Maybe'] as const)('asks a Guest who RSVPs %s to answer the Questionnaire', (guestStatus) => {
    expect(asksQuestionnaire(questionnaire, guestStatus)).toBe(true)
  })

  it('asks nothing of a Guest who RSVPs Can\'t Go', () => {
    expect(asksQuestionnaire(questionnaire, 'Can\'t Go')).toBe(false)
  })

  it('asks nothing while the Questionnaire is off or has no questions', () => {
    expect(asksQuestionnaire({ ...questionnaire, isEnabled: false }, 'Going')).toBe(false)
    expect(asksQuestionnaire({ isEnabled: true, questions: [] }, 'Going')).toBe(false)
  })
})

describe('isQuestionnaireComplete', () => {
  it('is incomplete while a required question is unanswered or blank', () => {
    expect(isQuestionnaireComplete([allergies, days], [])).toBe(false)
    expect(isQuestionnaireComplete([allergies, days], [{ questionId: allergies.id, answer: '  ' }])).toBe(false)
  })

  it('is complete once every required question is answered, optional ones left blank', () => {
    expect(isQuestionnaireComplete([allergies, days], [{ questionId: allergies.id, answer: 'Peanuts' }])).toBe(true)
  })

  it('takes a required Checkbox question with nothing ticked as unanswered', () => {
    const requiredDays = { ...days, isRequired: true }
    expect(isQuestionnaireComplete([requiredDays], [{ questionId: days.id, answer: [] }])).toBe(false)
    expect(isQuestionnaireComplete([requiredDays], [{ questionId: days.id, answer: ['Sat'] }])).toBe(true)
  })
})

describe('toggleChoice', () => {
  it('ticks an unticked choice, in the question\'s order', () => {
    expect(toggleChoice(days, ['Sun'], 'Fri')).toEqual(['Fri', 'Sun'])
  })

  it('unticks a ticked choice', () => {
    expect(toggleChoice(days, ['Fri', 'Sun'], 'Fri')).toEqual(['Sun'])
  })
})

describe('formatAnswer', () => {
  it('shows a written or picked answer as it is', () => {
    expect(formatAnswer('Peanuts')).toBe('Peanuts')
  })

  it('lists the ticked choices of a Checkbox question', () => {
    expect(formatAnswer(['Fri', 'Sun'])).toBe('Fri, Sun')
  })

  it('shows a dash for a question left unanswered', () => {
    expect(formatAnswer(undefined)).toBe('—')
  })
})
