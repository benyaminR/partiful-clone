import { Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { publishEvent } from './event-api'
import { formatEventTime } from './format-event-time'
import { eventStyles } from './event-styles'
import { HostActionBar } from './host-action-bar'
import { useEvent } from './use-event'

/**
 * The Event page: title, date/time with timezone, location, description and Host. Its Host and
 * Cohosts get the Host Action Bar; the Host can publish a Draft here.
 */
export function EventPageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const { event, setEvent, message, setMessage } = useEvent(id)
  const [isPublishing, setIsPublishing] = useState(false)

  async function publish() {
    setIsPublishing(true)
    const result = await publishEvent(API_URL, id, authorizedFetch)
    setIsPublishing(false)
    if (result.isOk) setEvent(result.event)
    else setMessage(result.message)
  }

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="event-page-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  return (
    <View style={eventStyles.screen}>
      <ScrollView contentContainerStyle={[eventStyles.scroll, event.viewerRole !== null && eventStyles.scrollAboveActionBar]}>
        <Stack.Screen options={{ title: event.title }} />
        {event.status !== 'Published' && (
          <View testID="event-status" style={eventStyles.badge}><Text style={eventStyles.badgeText}>{event.status}</Text></View>
        )}
        <Text testID="event-page-title" style={eventStyles.title}>{event.title}</Text>
        <Text testID="event-page-time" style={eventStyles.detail}>{formatEventTime(event)}</Text>
        {event.locationText !== null && <Text testID="event-page-location" style={eventStyles.detail}>{event.locationText}</Text>}
        <Text testID="event-page-host" style={eventStyles.hint}>Hosted by {event.host.displayName}</Text>
        {event.description !== null && <Text testID="event-page-description" style={eventStyles.description}>{event.description}</Text>}
        {message !== undefined && <Text style={eventStyles.error}>{message}</Text>}
        {event.viewerRole === 'Host' && event.status === 'Draft' && (
          <PublishButton isPublishing={isPublishing} onPress={publish} />
        )}
      </ScrollView>
      <HostActionBar event={event} />
    </View>
  )
}

function PublishButton({ isPublishing, onPress }: { isPublishing: boolean, onPress: () => void }) {
  return (
    <Pressable
      testID="event-page-publish" accessibilityRole="button" disabled={isPublishing}
      style={[eventStyles.primaryButton, isPublishing && eventStyles.disabled]} onPress={onPress}
    >
      <Text style={eventStyles.primaryButtonText}>Publish</Text>
    </Pressable>
  )
}
