import type { SearchEventResult } from '@partiful-clone/shared'
import { router } from 'expo-router'
import type { StyleProp, ViewStyle } from 'react-native'
import { Pressable, Text } from 'react-native'
import { CoverImage } from '@/features/covers/cover-image'
import { eventTimeLabel } from '@/features/events/date-poll-input'
import { eventStyles } from '@/features/events/event-styles'

/** A Public Event's card on Explore: its cover, title and time. Tapping it opens the Event page. */
export function ExploreEventCard({ testID, event, style }: { testID: string, event: SearchEventResult['event'], style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" style={[eventStyles.card, style]} onPress={() => router.push(`/e/${event.id}`)}>
      <CoverImage cover={event.cover} style={eventStyles.cardCover} />
      <Text style={eventStyles.cardTitle} numberOfLines={2}>{event.title}</Text>
      <Text style={eventStyles.hint}>{eventTimeLabel(event)}</Text>
    </Pressable>
  )
}
