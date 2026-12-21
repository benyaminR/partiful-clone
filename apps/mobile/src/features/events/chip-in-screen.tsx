import { CHIP_IN_CURRENCIES, CHIP_IN_HANDLE_APPS, CHIP_IN_REQUIREMENTS, type EventPage, type PaidGuest } from '@partiful-clone/shared'
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { readChipInInput, toChipInInput, type ChipInInput } from './chip-in-input'
import { CHIP_IN_NOTICE } from './chip-in-notice'
import { fetchPaidGuests, saveChipIn } from './event-api'
import { eventStyles } from './event-styles'
import { initialsOf } from './guest-list-preview'
import { useEvent } from './use-event'

/** A testID-safe slug of a label, e.g. `cash-app` for Cash App. */
const slug = (label: string) => label.toLowerCase().replace(/[^a-z]+/g, '-')

/** Chip In in the Event Settings menu: set an Optional or Required amount, its currency and the Chip In Handles, and see who says they paid. */
export function ChipInScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { event, message } = useEvent(id)

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="chip-in-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }
  return (
    <ScrollView contentContainerStyle={eventStyles.scroll} keyboardShouldPersistTaps="handled">
      <ChipInForm event={event} />
      {event.chipIn !== null && <PaidGuestsList eventId={event.id} />}
    </ScrollView>
  )
}

function ChipInForm({ event }: { event: EventPage }) {
  const { authorizedFetch } = useSession()
  const [input, setInput] = useState(() => toChipInInput(event.chipIn))
  const [message, setMessage] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  const change = (changed: Partial<ChipInInput>) => setInput((current) => ({ ...current, ...changed }))

  async function save() {
    const reading = readChipInInput(input)
    if (!reading.isValid) return setMessage(reading.message)

    setIsSaving(true)
    const result = await saveChipIn(API_URL, event.id, reading.request, authorizedFetch)
    setIsSaving(false)
    if (result.isOk) router.back()
    else setMessage(result.message)
  }

  return (
    <>
      <View style={eventStyles.cardRow}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Ask Guests to Chip In</Text>
        <Switch testID="chip-in-toggle" value={input.hasChipIn} onValueChange={(hasChipIn) => change({ hasChipIn })} />
      </View>

      {input.hasChipIn && (
        <>
          <View style={eventStyles.chips}>
            {CHIP_IN_REQUIREMENTS.map((requirement) => (
              <Choice
                key={requirement} testID={`chip-in-requirement-${slug(requirement)}`} label={requirement}
                isSelected={input.requirement === requirement} onPress={() => change({ requirement })}
              />
            ))}
          </View>

          <Text style={eventStyles.label}>Amount per Guest</Text>
          <TextInput
            testID="chip-in-amount" style={eventStyles.input} placeholder="25.00" keyboardType="decimal-pad"
            value={input.amount} onChangeText={(amount) => change({ amount })}
          />

          <Text style={eventStyles.label}>Currency</Text>
          <View style={eventStyles.chips}>
            {CHIP_IN_CURRENCIES.map((currency) => (
              <Choice
                key={currency} testID={`chip-in-currency-${currency}`} label={currency}
                isSelected={input.currency === currency} onPress={() => change({ currency })}
              />
            ))}
          </View>

          <Text style={eventStyles.label}>Where Guests pay you</Text>
          {CHIP_IN_HANDLE_APPS.map((app) => (
            <TextInput
              key={app} testID={`chip-in-handle-${slug(app)}`} style={eventStyles.input} placeholder={`${app} handle`}
              autoCapitalize="none" autoCorrect={false}
              value={input.handles[app]} onChangeText={(handle) => change({ handles: { ...input.handles, [app]: handle } })}
            />
          ))}

          <Text testID="chip-in-notice" style={eventStyles.hint}>{CHIP_IN_NOTICE}</Text>
        </>
      )}

      {message !== undefined && <Text testID="chip-in-message" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="chip-in-save" accessibilityRole="button" disabled={isSaving}
        style={[eventStyles.primaryButton, isSaving && eventStyles.disabled]} onPress={save}
      >
        <Text style={eventStyles.primaryButtonText}>Save</Text>
      </Pressable>
    </>
  )
}

function Choice({ testID, label, isSelected, onPress }: { testID: string, label: string, isSelected: boolean, onPress: () => void }) {
  return (
    <Pressable
      testID={testID} accessibilityRole="button" accessibilityState={{ selected: isSelected }}
      style={[eventStyles.tab, isSelected && eventStyles.tabSelected]} onPress={onPress}
    >
      <Text style={[eventStyles.tabText, isSelected && eventStyles.tabTextSelected]}>{label}</Text>
    </Pressable>
  )
}

/** The Guests who say they paid the Chip In, earliest first. Never verified. */
function PaidGuestsList({ eventId }: { eventId: string }) {
  const { authorizedFetch } = useSession()
  const [guests, setGuests] = useState<PaidGuest[]>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchPaidGuests(API_URL, eventId, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setGuests(result.guests)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [eventId, authorizedFetch]))

  return (
    <View testID="chip-in-paid-guests" style={eventStyles.card}>
      <Text style={eventStyles.cardTitle}>Who says they paid</Text>
      {message !== undefined && <Text style={eventStyles.error}>{message}</Text>}
      {guests === undefined && message === undefined && <ActivityIndicator />}
      {guests?.length === 0 && <Text style={eventStyles.hint}>No one has marked "I paid" yet.</Text>}
      {guests?.map((guest) => (
        <View key={guest.id} testID={`chip-in-paid-guest-${guest.id}`} style={eventStyles.cardRow}>
          <View accessibilityLabel={guest.displayName} style={eventStyles.avatar}>
            <Text style={eventStyles.avatarText}>{initialsOf(guest.displayName)}</Text>
          </View>
          <Text style={eventStyles.detail}>{guest.displayName}</Text>
        </View>
      ))}
    </View>
  )
}
