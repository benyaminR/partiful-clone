import type { QuestionnaireResponses } from '@partiful-clone/shared'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Share, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { exportQuestionnaireResponses, fetchQuestionnaireResponses } from './event-api'
import { eventStyles } from './event-styles'
import { formatAnswer } from './questionnaire-answers'

/**
 * The Questionnaire responses, opened from the More menu or the Questionnaire settings: each Guest's answers, earliest
 * RSVP first, and Export CSV, which hands the responses to the share sheet. Hosts and Cohosts only.
 */
export function QuestionnaireResponsesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const [responses, setResponses] = useState<QuestionnaireResponses>()
  const [message, setMessage] = useState<string>()
  const [isExporting, setIsExporting] = useState(false)

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchQuestionnaireResponses(API_URL, id, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setResponses({ questions: result.questions, responses: result.responses })
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [id, authorizedFetch]))

  async function exportCsv() {
    setIsExporting(true)
    const result = await exportQuestionnaireResponses(API_URL, id, authorizedFetch)
    setIsExporting(false)
    if (!result.isOk) return setMessage(result.message)
    await Share.share({ title: 'questionnaire-responses.csv', message: result.csv })
  }

  if (responses === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="questionnaire-responses-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  return (
    <ScrollView testID="questionnaire-responses" contentContainerStyle={eventStyles.scroll}>
      {message !== undefined && <Text testID="questionnaire-responses-message" style={eventStyles.error}>{message}</Text>}
      {responses.responses.length === 0 && (
        <Text testID="questionnaire-responses-empty" style={eventStyles.hint}>No Guest has answered the Questionnaire yet.</Text>
      )}
      {responses.responses.map(({ guest, guestStatus, answers }) => {
        const answerOf = new Map(answers.map(({ questionId, answer }) => [questionId, answer]))
        return (
          <View key={guest.id} testID={`questionnaire-response-${guest.id}`} style={eventStyles.card}>
            <Text style={eventStyles.cardTitle}>{guest.displayName}</Text>
            <Text style={eventStyles.hint}>{guestStatus}</Text>
            {responses.questions.map((question) => (
              <View key={question.id} style={eventStyles.eventSection}>
                <Text style={eventStyles.label}>{question.prompt}</Text>
                <Text style={eventStyles.detail}>{formatAnswer(answerOf.get(question.id))}</Text>
              </View>
            ))}
          </View>
        )
      })}
      <Pressable
        testID="questionnaire-responses-export" accessibilityRole="button" disabled={isExporting || responses.responses.length === 0}
        style={[eventStyles.primaryButton, (isExporting || responses.responses.length === 0) && eventStyles.disabled]} onPress={exportCsv}
      >
        <Text style={eventStyles.primaryButtonText}>Export CSV</Text>
      </Pressable>
    </ScrollView>
  )
}
