import { RSVP_BUTTON_STYLES, type EventPage } from '@partiful-clone/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { saveRsvpOptions } from './event-api'
import { eventStyles } from './event-styles'
import { rsvpButtonLook } from './rsvp-bar'
import { readRsvpOptionsInput, toRsvpOptionsInput, type RsvpOptionsInput } from './rsvp-options-input'
import { useEvent } from './use-event'

/** RSVP Options in the Event Settings menu: offer Maybe or not, allow Guests to invite Mutuals, pick the RSVP Button Style and set the RSVP Deadline. */
export function RsvpOptionsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { event, message } = useEvent(id)

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="rsvp-options-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }
  return <RsvpOptionsForm event={event} />
}

function RsvpOptionsForm({ event }: { event: EventPage }) {
  const { authorizedFetch } = useSession()
  const [input, setInput] = useState(() => toRsvpOptionsInput(event.rsvpOptions, event.timezone))
  const [message, setMessage] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  const change = (changed: Partial<RsvpOptionsInput>) => setInput((current) => ({ ...current, ...changed }))

  async function save() {
    const reading = readRsvpOptionsInput(input)
    if (!reading.isValid) return setMessage(reading.message)

    setIsSaving(true)
    const result = await saveRsvpOptions(API_URL, event.id, reading.request, authorizedFetch)
    setIsSaving(false)
    if (result.isOk) router.back()
    else setMessage(result.message)
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll} keyboardShouldPersistTaps="handled">
      <View style={eventStyles.cardRow}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Accept RSVPs until a deadline</Text>
        <Switch testID="rsvp-options-has-deadline" value={input.hasRsvpDeadline} onValueChange={(hasRsvpDeadline) => change({ hasRsvpDeadline })} />
      </View>
      {input.hasRsvpDeadline && (
        <>
          <Text style={eventStyles.hint}>RSVP Deadline, in {event.timezone}</Text>
          <View style={eventStyles.row}>
            <TextInput
              testID="rsvp-options-deadline-date" style={[eventStyles.input, eventStyles.rowItem]} placeholder="YYYY-MM-DD"
              value={input.rsvpDeadlineDate} onChangeText={(rsvpDeadlineDate) => change({ rsvpDeadlineDate })}
            />
            <TextInput
              testID="rsvp-options-deadline-time" style={[eventStyles.input, eventStyles.rowItem]} placeholder="HH:MM"
              value={input.rsvpDeadlineTime} onChangeText={(rsvpDeadlineTime) => change({ rsvpDeadlineTime })}
            />
          </View>
        </>
      )}

      <View style={eventStyles.cardRow}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Offer Maybe</Text>
        <Switch testID="rsvp-options-maybe" value={input.isMaybeEnabled} onValueChange={(isMaybeEnabled) => change({ isMaybeEnabled })} />
      </View>

      <View style={eventStyles.cardRow}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Allow Guests to invite Mutuals</Text>
        <Switch
          testID="rsvp-options-guests-invite-mutuals" value={input.allowsGuestsToInviteMutuals}
          onValueChange={(allowsGuestsToInviteMutuals) => change({ allowsGuestsToInviteMutuals })}
        />
      </View>

      <Text style={eventStyles.label}>RSVP Button Style</Text>
      <View style={eventStyles.chips}>
        {RSVP_BUTTON_STYLES.map((rsvpButtonStyle) => {
          const isSelected = input.rsvpButtonStyle === rsvpButtonStyle
          return (
            <Pressable
              key={rsvpButtonStyle} testID={`rsvp-options-button-style-${rsvpButtonStyle}`} accessibilityRole="button"
              accessibilityState={{ selected: isSelected }} style={[eventStyles.tab, isSelected && eventStyles.tabSelected]}
              onPress={() => change({ rsvpButtonStyle })}
            >
              <Text style={[eventStyles.tabText, isSelected && eventStyles.tabTextSelected]}>
                {rsvpButtonStyle} · {rsvpButtonLook(rsvpButtonStyle, 'Going').label}
              </Text>
            </Pressable>
          )
        })}
      </View>

      {message !== undefined && <Text testID="rsvp-options-message" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="rsvp-options-save" accessibilityRole="button" disabled={isSaving}
        style={[eventStyles.primaryButton, isSaving && eventStyles.disabled]} onPress={save}
      >
        <Text style={eventStyles.primaryButtonText}>Save</Text>
      </Pressable>
    </ScrollView>
  )
}
