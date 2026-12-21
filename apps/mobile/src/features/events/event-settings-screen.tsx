import { router, useLocalSearchParams } from 'expo-router'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { eventStyles } from './event-styles'
import { eventSettingsSections, type EventSettingsSection } from './event-settings-sections'
import { useEvent } from './use-event'

/** Where each built section of the Event Settings menu opens. */
const SECTION_PATHS: Partial<Record<EventSettingsSection, (eventId: string) => string>> = {
  'Manage Hosts': (eventId) => `/e/${eventId}/manage-hosts`,
  'RSVP Options': (eventId) => `/e/${eventId}/rsvp-options`,
  'Chip In': (eventId) => `/e/${eventId}/chip-in`,
  // Visibility and Guest List Display are set together, on one screen (SPEC 3.3, "Audience/Privacy & Display").
  'Audience/Privacy': (eventId) => `/e/${eventId}/display-and-privacy`,
  'Display & Privacy': (eventId) => `/e/${eventId}/display-and-privacy`,
  Community: (eventId) => `/e/${eventId}/linked-community`,
  Questionnaire: (eventId) => `/e/${eventId}/questionnaire`,
  'Auto-Reminders': (eventId) => `/e/${eventId}/auto-reminders`,
  'Photo Album': (eventId) => `/album/${eventId}`,
  Tickets: (eventId) => `/e/${eventId}/tickets`,
  'Help/Support': (eventId) => `/e/${eventId}/help-support`,
}

/** The Event Settings menu: the hub of an Event's host settings, listing the sections built so far. */
export function EventSettingsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { event, message } = useEvent(id)

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="event-settings-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  const sections = eventSettingsSections(event)
  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      {sections.length === 0 && <Text testID="event-settings-not-a-host" style={eventStyles.hint}>Only the Event's Hosts can change its settings.</Text>}
      {sections.map((section) => {
        const path = SECTION_PATHS[section]
        return (
          <Pressable
            key={section} testID={`event-settings-${section.toLowerCase().replace(/[^a-z]+/g, '-')}`} accessibilityRole="button"
            style={eventStyles.menuRow} onPress={path === undefined ? undefined : () => router.push(path(event.id))}
          >
            <Text style={eventStyles.menuRowText}>{section}</Text>
          </Pressable>
        )
      })}
    </ScrollView>
  )
}
