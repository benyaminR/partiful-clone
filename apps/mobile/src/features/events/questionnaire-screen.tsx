import { QUESTION_KINDS, type EventPage } from '@partiful-clone/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { moveItem } from './custom-fields-input'
import { saveQuestionnaire } from './event-api'
import { eventStyles } from './event-styles'
import { addQuestion, changeQuestionKind, readQuestionnaireInput, toQuestionnaireInput, type QuestionInput } from './questionnaire-input'
import { useEvent } from './use-event'

/** Questionnaire in the Event Settings menu: turn it on or off, and build its questions with their kinds, choices and required flags, in order. */
export function QuestionnaireScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { event, message } = useEvent(id)

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="questionnaire-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }
  return <QuestionnaireBuilder event={event} />
}

function QuestionnaireBuilder({ event }: { event: EventPage }) {
  const { authorizedFetch } = useSession()
  const [input, setInput] = useState(() => toQuestionnaireInput(event.questionnaire))
  const [message, setMessage] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  const changeQuestions = (questions: QuestionInput[]) => setInput((current) => ({ ...current, questions }))
  const changeQuestion = (index: number, changed: QuestionInput) =>
    changeQuestions(input.questions.map((question, each) => (each === index ? changed : question)))

  async function save() {
    const reading = readQuestionnaireInput(input)
    if (!reading.isValid) return setMessage(reading.message)

    setIsSaving(true)
    const result = await saveQuestionnaire(API_URL, event.id, reading.request, authorizedFetch)
    setIsSaving(false)
    if (result.isOk) router.back()
    else setMessage(result.message)
  }

  return (
    <ScrollView testID="questionnaire" contentContainerStyle={eventStyles.scroll} keyboardShouldPersistTaps="handled">
      <View style={eventStyles.cardRow}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Ask Guests these questions when they RSVP</Text>
        <Switch testID="questionnaire-enabled" value={input.isEnabled} onValueChange={(isEnabled) => setInput((current) => ({ ...current, isEnabled }))} />
      </View>

      {input.questions.map((question, index) => (
        <QuestionRow
          key={question.id ?? `new-${index}`} index={index} question={question} count={input.questions.length}
          onChange={(changed) => changeQuestion(index, changed)}
          onMove={(offset) => changeQuestions(moveItem(input.questions, index, offset))}
          onRemove={() => changeQuestions(input.questions.filter((_, each) => each !== index))}
        />
      ))}

      <Pressable testID="questionnaire-add-question" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={() => setInput(addQuestion)}>
        <Text style={eventStyles.secondaryButtonText}>+ Add question</Text>
      </Pressable>

      {message !== undefined && <Text testID="questionnaire-message" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="questionnaire-save" accessibilityRole="button" disabled={isSaving}
        style={[eventStyles.primaryButton, isSaving && eventStyles.disabled]} onPress={save}
      >
        <Text style={eventStyles.primaryButtonText}>Save</Text>
      </Pressable>
      <Pressable
        testID="questionnaire-view-responses" accessibilityRole="button" style={eventStyles.secondaryButton}
        onPress={() => router.push(`/e/${event.id}/questionnaire-responses`)}
      >
        <Text style={eventStyles.secondaryButtonText}>View responses</Text>
      </Pressable>
    </ScrollView>
  )
}

/** A question of the builder: its prompt, Question Kind, choices for Multiple Choice and Checkbox, required flag, and moving or removing it. */
function QuestionRow({ index, question, count, onChange, onMove, onRemove }: {
  index: number
  question: QuestionInput
  count: number
  onChange: (question: QuestionInput) => void
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}) {
  const changeChoice = (choiceIndex: number, text: string) =>
    onChange({ ...question, choices: question.choices.map((choice, each) => (each === choiceIndex ? text : choice)) })

  return (
    <View testID={`questionnaire-question-${index}`} style={eventStyles.builderRow}>
      <TextInput
        testID={`questionnaire-question-${index}-prompt`} style={eventStyles.input} placeholder="Question"
        value={question.prompt} onChangeText={(prompt) => onChange({ ...question, prompt })}
      />
      <View style={eventStyles.chips}>
        {QUESTION_KINDS.map((kind) => {
          const isSelected = question.kind === kind
          return (
            <Pressable
              key={kind} testID={`questionnaire-question-${index}-kind-${kind.toLowerCase().replaceAll(' ', '-')}`} accessibilityRole="button"
              accessibilityState={{ selected: isSelected }} style={[eventStyles.tab, isSelected && eventStyles.tabSelected]}
              onPress={() => onChange(changeQuestionKind(question, kind))}
            >
              <Text style={[eventStyles.tabText, isSelected && eventStyles.tabTextSelected]}>{kind}</Text>
            </Pressable>
          )
        })}
      </View>

      {question.choices.map((choice, choiceIndex) => (
        <View key={choiceIndex} style={eventStyles.cardRow}>
          <TextInput
            testID={`questionnaire-question-${index}-choice-${choiceIndex}`} style={[eventStyles.input, eventStyles.rowItem]}
            placeholder={`Choice ${choiceIndex + 1}`} value={choice} onChangeText={(text) => changeChoice(choiceIndex, text)}
          />
          <Pressable
            testID={`questionnaire-question-${index}-remove-choice-${choiceIndex}`} accessibilityRole="button" accessibilityLabel={`Remove choice ${choiceIndex + 1}`}
            onPress={() => onChange({ ...question, choices: question.choices.filter((_, each) => each !== choiceIndex) })}
          >
            <Text style={eventStyles.textButton}>✕</Text>
          </Pressable>
        </View>
      ))}
      {question.choices.length > 0 && (
        <Pressable
          testID={`questionnaire-question-${index}-add-choice`} accessibilityRole="button"
          onPress={() => onChange({ ...question, choices: [...question.choices, ''] })}
        >
          <Text style={eventStyles.textButton}>+ Add choice</Text>
        </Pressable>
      )}

      <View style={eventStyles.cardRow}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Required</Text>
        <Switch
          testID={`questionnaire-question-${index}-required`} value={question.isRequired}
          onValueChange={(isRequired) => onChange({ ...question, isRequired })}
        />
      </View>
      <View style={eventStyles.row}>
        <Pressable testID={`questionnaire-question-${index}-up`} accessibilityRole="button" disabled={index === 0} onPress={() => onMove(-1)}>
          <Text style={[eventStyles.textButton, index === 0 && eventStyles.disabled]}>↑ Up</Text>
        </Pressable>
        <Pressable testID={`questionnaire-question-${index}-down`} accessibilityRole="button" disabled={index === count - 1} onPress={() => onMove(1)}>
          <Text style={[eventStyles.textButton, index === count - 1 && eventStyles.disabled]}>↓ Down</Text>
        </Pressable>
        <Pressable testID={`questionnaire-question-${index}-remove`} accessibilityRole="button" onPress={onRemove}>
          <Text style={[eventStyles.textButton, eventStyles.destructiveText]}>Remove</Text>
        </Pressable>
      </View>
    </View>
  )
}
