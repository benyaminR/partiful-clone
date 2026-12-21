import type { Event } from '@partiful-clone/shared'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, Pressable, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { CoverImage } from '@/features/covers/cover-image'
import { ApiHealthBadge } from '@/features/health/api-health-badge'
import { API_URL } from '@/features/health/api-url'
import { fetchHomeEvents, type HomeTab } from './event-api'
import { formatEventTime } from './format-event-time'
import { eventStyles } from './event-styles'

const HOME_TABS: { tab: HomeTab, title: string, empty: string }[] = [
  { tab: 'next-up', title: 'Next Up', empty: 'Nothing coming up. RSVP Going or Maybe to an Event and it shows here.' },
  { tab: 'invites', title: 'Invites', empty: 'No Events you\'re Invited to right now.' },
  { tab: 'hosting', title: 'Hosting', empty: 'You aren\'t hosting any Events yet. Create one from the Create tab.' },
]

/**
 * Home with its Next Up, Invites and Hosting tabs. Next Up: upcoming Events the User is Going or
 * Maybe to or hosts; Invites: upcoming Events they are Invited to; Hosting: Events they host, Drafts
 * included. Refetched on focus and on switching tabs.
 */
export function HomeScreen() {
  const { authorizedFetch } = useSession()
  const [selectedTab, setSelectedTab] = useState<HomeTab>('next-up')
  const [listed, setListed] = useState<{ tab: HomeTab, events: Event[] }>()
  const [message, setMessage] = useState<string>()

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchHomeEvents(API_URL, selectedTab, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) {
        setListed({ tab: selectedTab, events: result.events })
        setMessage(undefined)
      } else {
        setMessage(result.message)
      }
    })
    return () => { isFocused = false }
  }, [authorizedFetch, selectedTab]))

  const events = listed?.tab === selectedTab ? listed.events : undefined
  const { empty } = HOME_TABS.find(({ tab }) => tab === selectedTab)!
  return (
    <FlatList
      contentContainerStyle={eventStyles.scroll}
      data={events ?? []}
      keyExtractor={(event) => event.id}
      ListHeaderComponent={
        <View style={eventStyles.tabs}>
          {HOME_TABS.map(({ tab, title }) => {
            const isSelected = tab === selectedTab
            return (
              <Pressable
                key={tab} testID={`home-tab-${tab}`} accessibilityRole="tab" accessibilityState={{ selected: isSelected }}
                style={[eventStyles.tab, isSelected && eventStyles.tabSelected]} onPress={() => setSelectedTab(tab)}
              >
                <Text style={[eventStyles.tabText, isSelected && eventStyles.tabTextSelected]}>{title}</Text>
              </Pressable>
            )
          })}
          <ApiHealthBadge />
        </View>
      }
      ListEmptyComponent={
        message !== undefined
          ? <Text style={eventStyles.error}>{message}</Text>
          : events !== undefined ? <Text style={eventStyles.hint}>{empty}</Text> : undefined
      }
      renderItem={({ item: event }) => (
        <Pressable
          testID={`${selectedTab}-event-${event.id}`} accessibilityRole="button" style={[eventStyles.card, eventStyles.cardRow]}
          onPress={() => router.push(`/e/${event.id}`)}
        >
          <CoverImage testID={`${selectedTab}-event-cover-${event.id}`} cover={event.cover} style={eventStyles.cardCover} />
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
