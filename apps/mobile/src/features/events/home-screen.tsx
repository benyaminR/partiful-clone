import type { Event } from '@partiful-clone/shared'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, Pressable, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { CoverImage } from '@/features/covers/cover-image'
import { ApiHealthBadge } from '@/features/health/api-health-badge'
import { API_URL } from '@/features/health/api-url'
import { fetchHostingEvents } from './event-api'
import { formatEventTime } from './format-event-time'
import { eventStyles } from './event-styles'

/** Home with its Hosting tab: the Drafts and Published Events the User hosts. Refetched on focus. */
export function HomeScreen() {
  const { authorizedFetch } = useSession()
  const [events, setEvents] = useState<Event[]>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchHostingEvents(API_URL, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) {
        setEvents(result.events)
        setMessage(undefined)
      } else {
        setMessage(result.message)
      }
    })
    return () => { isFocused = false }
  }, [authorizedFetch]))

  return (
    <FlatList
      contentContainerStyle={eventStyles.scroll}
      data={events ?? []}
      keyExtractor={(event) => event.id}
      ListHeaderComponent={
        <View style={eventStyles.tabs}>
          <View testID="home-tab-hosting" style={[eventStyles.tab, eventStyles.tabSelected]}>
            <Text style={[eventStyles.tabText, eventStyles.tabTextSelected]}>Hosting</Text>
          </View>
          <ApiHealthBadge />
        </View>
      }
      ListEmptyComponent={
        message !== undefined
          ? <Text style={eventStyles.error}>{message}</Text>
          : events !== undefined ? <Text style={eventStyles.hint}>You aren't hosting any Events yet. Create one from the Create tab.</Text> : undefined
      }
      renderItem={({ item: event }) => (
        <Pressable
          testID={`hosting-event-${event.id}`} accessibilityRole="button" style={[eventStyles.card, eventStyles.cardRow]}
          onPress={() => router.push(`/e/${event.id}`)}
        >
          <CoverImage testID={`hosting-event-cover-${event.id}`} cover={event.cover} style={eventStyles.cardCover} />
          <View style={eventStyles.cardDetails}>
            {event.status !== 'Published' && (
              <View style={eventStyles.badge}><Text style={eventStyles.badgeText}>{event.status}</Text></View>
            )}
            <Text style={eventStyles.cardTitle}>{event.title}</Text>
            <Text style={eventStyles.hint}>{formatEventTime(event)}</Text>
          </View>
        </Pressable>
      )}
    />
  )
}
