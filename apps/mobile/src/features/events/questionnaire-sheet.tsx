import type { Answer, Question, RsvpRequest } from '@partiful-clone/shared'
import { useState } from 'react'
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { eventStyles } from './event-styles'
import { isQuestionnaireComplete, toggleChoice } from './questionnaire-answers'

/**
 * The Questionnaire sheet a Guest answers when they RSVP Going or Maybe, prefilled with their earlier answers.
 * Its RSVP button stays disabled until every required question is answered; it then RSVPs with the answers.
 */
export function QuestionnaireSheet({ guestStatus, questions, answers: earlierAnswers, onRsvp, onClose }: {
  /** The Guest Status the Guest chose, or `undefined` while the sheet is closed. */
  guestStatus: RsvpRequest['guestStatus'] | undefined
  questions: Question[]
  answers: Answer[]
  onRsvp: (answers: Answer[]) => void
  onClose: () => void
}) {
  const [answers, setAnswers] = useState(earlierAnswers)
  const answerOf = new Map(answers.map(({ questionId, answer }) => [questionId, answer]))
  const answer = (questionId: string, changed: Answer['answer']) =>
    setAnswers((current) => [...current.filter((each) => each.questionId !== questionId), { questionId, answer: changed }])
  const isComplete = isQuestionnaireComplete(questions, answers)

  return (
    <Modal visible={guestStatus !== undefined} transparent animationType="slide" onRequestClose={onClose}>
      <View style={eventStyles.sheetBackdrop}>
        <ScrollView testID="questionnaire-sheet" style={eventStyles.sheet} contentContainerStyle={eventStyles.linkBox} keyboardShouldPersistTaps="handled">
          <Text style={eventStyles.cardTitle}>A few questions from the Host</Text>
          {questions.map((question, index) => (
            <View key={question.id} testID={`questionnaire-sheet-question-${index}`} style={eventStyles.eventSection}>
              <Text style={eventStyles.detail}>{question.prompt}{question.isRequired ? ' *' : ''}</Text>
              <AnswerField index={index} question={question} answer={answerOf.get(question.id)} onAnswer={(changed) => answer(question.id, changed)} />
            </View>
          ))}
          {!isComplete && <Text testID="questionnaire-sheet-incomplete" style={eventStyles.hint}>Answer every question marked * to RSVP.</Text>}
          <Pressable
            testID="questionnaire-sheet-rsvp" accessibilityRole="button" accessibilityState={{ disabled: !isComplete }} disabled={!isComplete}
            style={[eventStyles.primaryButton, !isComplete && eventStyles.disabled]} onPress={() => onRsvp(answers)}
          >
            <Text style={eventStyles.primaryButtonText}>RSVP {guestStatus}</Text>
          </Pressable>
          <Pressable testID="questionnaire-sheet-close" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={onClose}>
            <Text style={eventStyles.secondaryButtonText}>Not now</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  )
}

/** A text field for a Short or Long Answer question, or the question's choices to pick one of or tick. */
function AnswerField({ index, question, answer, onAnswer }: {
  index: number
  question: Question
  answer: Answer['answer'] | undefined
  onAnswer: (answer: Answer['answer']) => void
}) {
  if (question.kind === 'Short Answer' || question.kind === 'Long Answer') {
    const isLong = question.kind === 'Long Answer'
    return (
      <TextInput
        testID={`questionnaire-sheet-question-${index}-answer`} style={[eventStyles.input, isLong && eventStyles.multiline]} multiline={isLong}
        value={typeof answer === 'string' ? answer : ''} onChangeText={onAnswer}
      />
    )
  }

  const ticked = Array.isArray(answer) ? answer : []
  return (
    <View style={eventStyles.chips}>
      {question.choices.map((choice, choiceIndex) => {
        const isSelected = question.kind === 'Checkbox' ? ticked.includes(choice) : answer === choice
        return (
          <Pressable
            key={choice} testID={`questionnaire-sheet-question-${index}-choice-${choiceIndex}`}
            accessibilityRole={question.kind === 'Checkbox' ? 'checkbox' : 'radio'} accessibilityState={{ checked: isSelected }}
            style={[eventStyles.tab, isSelected && eventStyles.tabSelected]}
            onPress={() => onAnswer(question.kind === 'Checkbox' ? toggleChoice(question, ticked, choice) : choice)}
          >
            <Text style={[eventStyles.tabText, isSelected && eventStyles.tabTextSelected]}>{choice}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}
