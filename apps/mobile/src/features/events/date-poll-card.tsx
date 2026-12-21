import { formatEventTime, type DatePollOption, type EventPage } from '@partiful-clone/shared'
import { useState } from 'react'
import { Alert, Pressable, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { formatVoteCount, toggleDatePollVote, viewerDatePollVotes } from './date-poll-input'
import { pickDatePollWinner, saveDatePollVotes } from './event-api'
import { eventStyles } from './event-styles'

/**
 * The Event's open Date Poll: each Date Poll Option with how many voted for it. On a Published Event the viewer marks
 * every date that works for them; its Host and Cohosts pick the winner, which sets the Event's date.
 */
export function DatePollCard({ event, onChange }: { event: EventPage, onChange: (event: EventPage) => void }) {
  const { authorizedFetch } = useSession()
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState<string>()
  const { datePoll } = event
  if (datePoll === null || datePoll.winningOptionId !== null) return null
  const canVote = event.status === 'Published'

  async function save(request: () => ReturnType<typeof saveDatePollVotes>) {
    setIsSaving(true)
    const result = await request()
    setIsSaving(false)
    if (result.isOk) onChange(result.event)
    setMessage(result.isOk ? undefined : result.message)
  }

  const vote = (option: DatePollOption) =>
    save(() => saveDatePollVotes(API_URL, event.id, toggleDatePollVote(viewerDatePollVotes(datePoll), option.id), authorizedFetch))

  const pick = (option: DatePollOption) => Alert.alert('Pick this date?', `${formatEventTime({ ...option, timezone: event.timezone })}\n\nYour Guests get a Notification.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Pick', onPress: () => void save(() => pickDatePollWinner(API_URL, event.id, option.id, authorizedFetch)) },
  ])

  return (
    <View testID="date-poll" style={eventStyles.card}>
      <Text style={eventStyles.cardTitle}>Date Poll</Text>
      <Text style={eventStyles.hint}>{canVote ? 'Tap every date that works for you.' : 'Guests vote once you publish.'}</Text>
      {datePoll.options.map((option, index) => (
        <View key={option.id} testID={`date-poll-option-${index}`} style={[eventStyles.cardRow, { marginTop: 6 }]}>
          <Pressable
            testID={`date-poll-vote-${index}`} accessibilityRole="checkbox" accessibilityState={{ checked: option.viewerHasVoted, disabled: !canVote || isSaving }}
            disabled={!canVote || isSaving} onPress={() => void vote(option)}
            style={[eventStyles.tab, eventStyles.rowItem, option.viewerHasVoted && eventStyles.tabSelected, isSaving && eventStyles.disabled]}
          >
            <Text style={[eventStyles.tabText, option.viewerHasVoted && eventStyles.tabTextSelected]}>
              {formatEventTime({ ...option, timezone: event.timezone })}
            </Text>
            <Text testID={`date-poll-votes-${index}`} style={[eventStyles.hint, option.viewerHasVoted && eventStyles.tabTextSelected]}>
              {formatVoteCount(option.voteCount)}
            </Text>
          </Pressable>
          {event.viewerRole !== null && (
            <Pressable testID={`date-poll-pick-${index}`} accessibilityRole="button" disabled={isSaving} onPress={() => pick(option)}>
              <Text style={eventStyles.textButton}>Pick</Text>
            </Pressable>
          )}
        </View>
      ))}
      {message !== undefined && <Text testID="date-poll-error" style={eventStyles.error}>{message}</Text>}
    </View>
  )
}
