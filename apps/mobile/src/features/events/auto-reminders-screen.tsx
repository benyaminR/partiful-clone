import type { AutoReminders } from '@partiful-clone/shared'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { autoRemindersSentNote, readAutoRemindersInput, toAutoRemindersInput, type AutoRemindersInput } from './auto-reminders-input'
import { fetchAutoReminders, saveAutoReminders } from './event-api'
import { eventStyles } from './event-styles'
import { useEvent } from './use-event'

/** Auto-Reminders in the Event Settings menu: remind the Invited and Maybe Guests to RSVP N days before, and the Going Guests N hours before. */
export function AutoRemindersScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const { event, message: eventMessage } = useEvent(id)
  const [autoReminders, setAutoReminders] = useState<AutoReminders>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchAutoReminders(API_URL, id, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setAutoReminders(result.autoReminders)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [id, authorizedFetch]))

  if (event === undefined || autoReminders === undefined) {
    const error = eventMessage ?? message
    return (
      <View style={eventStyles.centered}>
        {error === undefined ? <ActivityIndicator /> : <Text testID="auto-reminders-error" style={eventStyles.error}>{error}</Text>}
      </View>
    )
  }
  return <AutoRemindersForm eventId={event.id} timezone={event.timezone} autoReminders={autoReminders} />
}

function AutoRemindersForm({ eventId, timezone, autoReminders }: { eventId: string, timezone: string, autoReminders: AutoReminders }) {
  const { authorizedFetch } = useSession()
  const [input, setInput] = useState(() => toAutoRemindersInput(autoReminders))
  const [message, setMessage] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  const change = (changed: Partial<AutoRemindersInput>) => setInput((current) => ({ ...current, ...changed }))
  const rsvpReminderSent = autoRemindersSentNote(autoReminders.rsvpReminder.sentAt, timezone)
  const startReminderSent = autoRemindersSentNote(autoReminders.startReminder.sentAt, timezone)

  async function save() {
    const reading = readAutoRemindersInput(input)
    if (!reading.isValid) return setMessage(reading.message)

    setIsSaving(true)
    const result = await saveAutoReminders(API_URL, eventId, reading.request, authorizedFetch)
    setIsSaving(false)
    if (result.isOk) router.back()
    else setMessage(result.message)
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll} keyboardShouldPersistTaps="handled">
      <View style={eventStyles.cardRow}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Remind to RSVP</Text>
        <Switch
          testID="auto-reminders-rsvp-reminder" value={input.isRsvpReminderEnabled}
          onValueChange={(isRsvpReminderEnabled) => change({ isRsvpReminderEnabled })}
        />
      </View>
      <Text style={eventStyles.hint}>Invited and Maybe Guests get a Notification this many days before the Event starts.</Text>
      {input.isRsvpReminderEnabled && (
        <View style={eventStyles.row}>
          <TextInput
            testID="auto-reminders-days-before" style={[eventStyles.input, eventStyles.rowItem]} keyboardType="number-pad"
            value={input.daysBefore} onChangeText={(daysBefore) => change({ daysBefore })}
          />
          <Text style={[eventStyles.detail, eventStyles.rowItem]}>days before</Text>
        </View>
      )}
      {rsvpReminderSent !== null && <Text testID="auto-reminders-rsvp-reminder-sent" style={eventStyles.hint}>{rsvpReminderSent}</Text>}

      <View style={eventStyles.cardRow}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Before the event</Text>
        <Switch
          testID="auto-reminders-start-reminder" value={input.isStartReminderEnabled}
          onValueChange={(isStartReminderEnabled) => change({ isStartReminderEnabled })}
        />
      </View>
      <Text style={eventStyles.hint}>Going Guests get a Notification this many hours before the Event starts.</Text>
      {input.isStartReminderEnabled && (
        <View style={eventStyles.row}>
          <TextInput
            testID="auto-reminders-hours-before" style={[eventStyles.input, eventStyles.rowItem]} keyboardType="number-pad"
            value={input.hoursBefore} onChangeText={(hoursBefore) => change({ hoursBefore })}
          />
          <Text style={[eventStyles.detail, eventStyles.rowItem]}>hours before</Text>
        </View>
      )}
      {startReminderSent !== null && <Text testID="auto-reminders-start-reminder-sent" style={eventStyles.hint}>{startReminderSent}</Text>}

      {message !== undefined && <Text testID="auto-reminders-message" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="auto-reminders-save" accessibilityRole="button" disabled={isSaving}
        style={[eventStyles.primaryButton, isSaving && eventStyles.disabled]} onPress={save}
      >
        <Text style={eventStyles.primaryButtonText}>Save</Text>
      </Pressable>
    </ScrollView>
  )
}
