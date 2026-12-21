import { GUEST_LIST_DISPLAYS, VISIBILITIES, type DisplayAndPrivacy, type EventPage } from '@partiful-clone/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { saveDisplayAndPrivacy } from './event-api'
import { eventStyles } from './event-styles'
import { useEvent } from './use-event'

/** What each Visibility means, as the screen explains it. */
const VISIBILITY_HINTS = {
  Private: 'Only people with the link can find it',
  Public: 'Shown in Explore, Search and Trending',
} as const

/** Audience/Privacy and Display & Privacy in the Event Settings menu: Visibility, Guest List Display and hiding the address until Going. */
export function DisplayAndPrivacyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { event, message } = useEvent(id)

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="display-and-privacy-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }
  return <DisplayAndPrivacyForm event={event} />
}

function DisplayAndPrivacyForm({ event }: { event: EventPage }) {
  const { authorizedFetch } = useSession()
  const [input, setInput] = useState<DisplayAndPrivacy>(() => ({
    visibility: event.visibility, guestListDisplay: event.guestListDisplay, isAddressHiddenUntilGoing: event.isAddressHiddenUntilGoing,
  }))
  const [message, setMessage] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  const change = (changed: Partial<DisplayAndPrivacy>) => setInput((current) => ({ ...current, ...changed }))

  async function save() {
    setIsSaving(true)
    const result = await saveDisplayAndPrivacy(API_URL, event.id, input, authorizedFetch)
    setIsSaving(false)
    if (result.isOk) router.back()
    else setMessage(result.message)
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      <Text style={eventStyles.label}>Visibility</Text>
      <View style={eventStyles.chips}>
        {VISIBILITIES.map((visibility) => (
          <Choice
            key={visibility} testID={`display-and-privacy-visibility-${visibility}`} label={visibility}
            isSelected={input.visibility === visibility} onPress={() => change({ visibility })}
          />
        ))}
      </View>
      <Text style={eventStyles.hint}>{VISIBILITY_HINTS[input.visibility]}</Text>

      <Text style={eventStyles.label}>Who sees the guest list</Text>
      <View style={eventStyles.chips}>
        {GUEST_LIST_DISPLAYS.map((guestListDisplay) => (
          <Choice
            key={guestListDisplay} testID={`display-and-privacy-guest-list-${guestListDisplay.toLowerCase().replace(/[^a-z]+/g, '-')}`}
            label={guestListDisplay} isSelected={input.guestListDisplay === guestListDisplay} onPress={() => change({ guestListDisplay })}
          />
        ))}
      </View>

      <View style={eventStyles.cardRow}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Hide address until Going</Text>
        <Switch
          testID="display-and-privacy-hide-address" accessibilityLabel="Hide address until Going" value={input.isAddressHiddenUntilGoing}
          onValueChange={(isAddressHiddenUntilGoing) => change({ isAddressHiddenUntilGoing })}
        />
      </View>
      <Text style={eventStyles.hint}>Guests who aren't Going see only the city.</Text>

      {message !== undefined && <Text testID="display-and-privacy-message" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="display-and-privacy-save" accessibilityRole="button" disabled={isSaving}
        style={[eventStyles.primaryButton, isSaving && eventStyles.disabled]} onPress={save}
      >
        <Text style={eventStyles.primaryButtonText}>Save</Text>
      </Pressable>
    </ScrollView>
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
