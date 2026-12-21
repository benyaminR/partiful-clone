import type { Answer, Question, Questionnaire, RsvpRequest } from '@partiful-clone/shared'

/** Whether an RSVP of `guestStatus` asks the Guest to answer the Questionnaire: Going and Maybe do while it is on and has questions. */
export const asksQuestionnaire = ({ isEnabled, questions }: Questionnaire, guestStatus: RsvpRequest['guestStatus']): boolean =>
  isEnabled && questions.length > 0 && guestStatus !== 'Can\'t Go'

const isAnswered = (answer: Answer['answer'] | undefined): boolean =>
  answer !== undefined && (Array.isArray(answer) ? answer.length > 0 : answer.trim() !== '')

/** Whether the answers leave no required question unanswered, so the Guest can RSVP. */
export function isQuestionnaireComplete(questions: Question[], answers: Answer[]): boolean {
  const answerOf = new Map(answers.map(({ questionId, answer }) => [questionId, answer]))
  return questions.every(({ id, isRequired }) => !isRequired || isAnswered(answerOf.get(id)))
}

/** The choices ticked on a Checkbox question once `choice` is ticked or unticked, in the question's order. */
export function toggleChoice({ choices }: Question, ticked: string[], choice: string): string[] {
  const isTicked = ticked.includes(choice)
  return choices.filter((each) => (each === choice ? !isTicked : ticked.includes(each)))
}

/** An answer as the responses screen shows it: the text or picked choice, the ticked choices listed, or a dash when unanswered. */
export function formatAnswer(answer: Answer['answer'] | undefined): string {
  if (answer === undefined) return '—'
  return Array.isArray(answer) ? answer.join(', ') : answer
}
