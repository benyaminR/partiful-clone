import type { Cover, Event } from '@partiful-clone/shared'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { savePickedCover, type PickedCover } from '@/features/covers/picked-cover'
import { CoverImage } from '@/features/covers/cover-image'
import { CoverPicker } from '@/features/covers/cover-picker'
import { API_URL } from '@/features/health/api-url'
import { fetchEvent, publishEvent } from './event-api'
import { formatEventTime } from './format-event-time'
import { eventStyles } from './event-styles'

/** The Event page: title, date/time with timezone, location, description and Host. A Host can publish a Draft here. */
export function EventPageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { stage, authorizedFetch } = useSession()
  const [event, setEvent] = useState<Event>()
  const [message, setMessage] = useState<string>()
  const [isPublishing, setIsPublishing] = useState(false)

  useEffect(() => {
    let isMounted = true
    fetchEvent(API_URL, id, authorizedFetch).then((result) => {
      if (!isMounted) return
      if (result.isOk) setEvent(result.event)
      else setMessage(result.message)
    })
    return () => { isMounted = false }
  }, [id, authorizedFetch])

  async function publish() {
    setIsPublishing(true)
    const result = await publishEvent(API_URL, id, authorizedFetch)
    setIsPublishing(false)
    if (result.isOk) setEvent(result.event)
    else setMessage(result.message)
  }

  async function changeCover(cover: PickedCover) {
    const result = await savePickedCover(API_URL, id, cover, authorizedFetch)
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

  const isHost = stage.status === 'signed-in' && stage.session.user.id === event.host.id
  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      <Stack.Screen options={{ title: event.title }} />
      <EventPageCover cover={event.cover} isHost={isHost} onPick={changeCover} />
      {event.status !== 'Published' && (
        <View testID="event-status" style={eventStyles.badge}><Text style={eventStyles.badgeText}>{event.status}</Text></View>
      )}
      <Text testID="event-page-title" style={eventStyles.title}>{event.title}</Text>
      <Text testID="event-page-time" style={eventStyles.detail}>{formatEventTime(event)}</Text>
      {event.locationText !== null && <Text testID="event-page-location" style={eventStyles.detail}>{event.locationText}</Text>}
      <Text testID="event-page-host" style={eventStyles.hint}>Hosted by {event.host.displayName}</Text>
      {event.description !== null && <Text testID="event-page-description" style={eventStyles.description}>{event.description}</Text>}
      {message !== undefined && <Text style={eventStyles.error}>{message}</Text>}
      {isHost && event.status === 'Draft' && (
        <PublishButton isPublishing={isPublishing} onPress={publish} />
      )}
    </ScrollView>
  )
}

/** The Event's Cover and, for its Host, the button that opens the Cover picker. */
function EventPageCover({ cover, isHost, onPick }: { cover: Cover | null, isHost: boolean, onPick: (cover: PickedCover) => void }) {
  const [isPickingCover, setIsPickingCover] = useState(false)
  return (
    <>
      <CoverImage testID="event-page-cover" cover={cover} />
      {isHost && (
        <>
          <Pressable testID="event-page-change-cover" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={() => setIsPickingCover(true)}>
            <Text style={eventStyles.secondaryButtonText}>{cover === null ? 'Add a cover' : 'Change cover'}</Text>
          </Pressable>
          <CoverPicker isVisible={isPickingCover} onClose={() => setIsPickingCover(false)} onPick={onPick} />
        </>
      )}
    </>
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
