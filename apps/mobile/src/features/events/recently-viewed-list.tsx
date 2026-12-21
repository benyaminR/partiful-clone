import type { Event } from '@partiful-clone/shared'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { eventTimeLabel } from './date-poll-input'
import { fetchHomeEvents } from './event-api'
import { eventStyles } from './event-styles'

/** Home's quick-access row of the upcoming Events the User opened most recently. Hidden until there is one. */
export function RecentlyViewedList() {
  const { authorizedFetch } = useSession()
  const [viewed, setViewed] = useState<Event[]>([])

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchHomeEvents(API_URL, 'recently-viewed', authorizedFetch).then((result) => {
      if (isFocused && result.isOk) setViewed(result.events)
    })
    return () => { isFocused = false }
  }, [authorizedFetch]))

  if (viewed.length === 0) return undefined
  return (
    <View testID="home-recently-viewed" style={{ gap: 8 }}>
      <Text style={eventStyles.cardTitle}>Recently viewed</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {viewed.map((event) => (
          <Pressable
            key={event.id} testID={`recently-viewed-event-${event.id}`} accessibilityRole="button" style={[eventStyles.card, { width: 180 }]}
            onPress={() => router.push(`/e/${event.id}`)}
          >
            <Text style={eventStyles.cardTitle} numberOfLines={1}>{event.title}</Text>
            <Text style={eventStyles.hint}>{eventTimeLabel(event)}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  )
}
