import type { LinkedEvents, CommunityPhoto, Event } from '@partiful-clone/shared'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Image, Pressable, StyleSheet, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { CoverImage } from '@/features/covers/cover-image'
import { eventTimeLabel } from '@/features/events/date-poll-input'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { fetchLinkedEvents, fetchCommunityPhotos } from './community-api'

/** The Community's upcoming and Past Linked Events the User may see, refetched on focus. */
function useLinkedEvents(communityId: string) {
  const { authorizedFetch } = useSession()
  const [events, setEvents] = useState<LinkedEvents>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchLinkedEvents(API_URL, communityId, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setEvents(result.events)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [communityId, authorizedFetch]))

  return { events, message }
}

/** The Events tab: the Community's upcoming and Past Linked Events the User may see. */
export function LinkedEventsTab({ communityId }: { communityId: string }) {
  const { events, message } = useLinkedEvents(communityId)

  if (message !== undefined) return <Text testID="linked-events-error" style={eventStyles.error}>{message}</Text>
  if (events === undefined) return null
  if (events.upcoming.length === 0 && events.past.length === 0) {
    return <Text testID="linked-events-empty" style={eventStyles.hint}>No Linked Events yet.</Text>
  }
  return (
    <View style={{ gap: 12 }}>
      {events.upcoming.length > 0 && <Text style={eventStyles.label}>Upcoming</Text>}
      {events.upcoming.map((event) => <LinkedEventCard key={event.id} event={event} />)}
      {events.past.length > 0 && <Text style={eventStyles.label}>Past</Text>}
      {events.past.map((event) => <LinkedEventCard key={event.id} event={event} />)}
    </View>
  )
}

/** The Home tab's upcoming Linked Events the User may see, soonest first; nothing when there are none. */
export function UpcomingLinkedEvents({ communityId }: { communityId: string }) {
  const { events, message } = useLinkedEvents(communityId)

  if (message !== undefined) return <Text testID="upcoming-linked-events-error" style={eventStyles.error}>{message}</Text>
  if (events === undefined || events.upcoming.length === 0) return null
  return (
    <View testID="upcoming-linked-events" style={{ gap: 12 }}>
      <Text style={eventStyles.label}>Upcoming</Text>
      {events.upcoming.map((event) => <LinkedEventCard key={event.id} event={event} />)}
    </View>
  )
}

function LinkedEventCard({ event }: { event: Event }) {
  return (
    <Pressable
      testID={`linked-event-${event.id}`} accessibilityRole="button" style={[eventStyles.card, eventStyles.cardRow]}
      onPress={() => router.push(`/e/${event.id}`)}
    >
      <CoverImage testID={`linked-event-cover-${event.id}`} cover={event.cover} style={eventStyles.cardCover} />
      <View style={eventStyles.cardDetails}>
        {event.status !== 'Published' && (
          <View style={eventStyles.badge}><Text style={eventStyles.badgeText}>{event.status}</Text></View>
        )}
        <Text style={eventStyles.cardTitle}>{event.title}</Text>
        <Text style={eventStyles.hint}>{eventTimeLabel(event)}</Text>
      </View>
    </Pressable>
  )
}

/** The Photos tab: the photos of the Linked Events' Photo Albums, newest first; each opens its Event's Photo Album. */
export function CommunityPhotosTab({ communityId }: { communityId: string }) {
  const { authorizedFetch } = useSession()
  const [photos, setPhotos] = useState<CommunityPhoto[]>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchCommunityPhotos(API_URL, communityId, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setPhotos(result.photos)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [communityId, authorizedFetch]))

  if (message !== undefined) return <Text testID="community-photos-error" style={eventStyles.error}>{message}</Text>
  if (photos === undefined) return null
  if (photos.length === 0) return <Text testID="community-photos-empty" style={eventStyles.hint}>Photos from Linked Events show up here.</Text>
  return (
    <View style={styles.grid}>
      {photos.map((photo) => (
        <Pressable
          key={photo.id} testID={`community-photo-${photo.id}`} accessibilityRole="imagebutton"
          accessibilityLabel={`Photo from ${photo.eventTitle} by ${photo.uploader.displayName}`}
          onPress={() => router.push(`/album/${photo.eventId}`)}
        >
          <Image source={{ uri: `${API_URL}${photo.url}` }} style={styles.thumbnail} resizeMode="cover" accessibilityIgnoresInvertColors />
        </Pressable>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  thumbnail: { width: 104, height: 104, borderRadius: 8, backgroundColor: '#eee' },
})
