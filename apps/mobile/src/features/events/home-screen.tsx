import type { Event } from '@partiful-clone/shared'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { FlatList, Pressable, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { CoverImage } from '@/features/covers/cover-image'
import { ApiHealthBadge } from '@/features/health/api-health-badge'
import { API_URL } from '@/features/health/api-url'
import { formatUnreadBadge } from '@/features/notifications/unread-badge'
import { useNotificationInbox } from '@/features/notifications/use-notification-inbox'
import { HomeCommunitiesRow } from '@/features/communities/home-communities-row'
import { ExploreNearYouCard } from '@/features/explore/explore-near-you-card'
import { eventTimeLabel } from './date-poll-input'
import { fetchHomeEvents, type HomeTab } from './event-api'
import { eventStyles } from './event-styles'
import { RecentlyViewedList } from './recently-viewed-list'

const HOME_TABS: { tab: Exclude<HomeTab, 'recently-viewed'>, title: string, empty: string }[] = [
  { tab: 'all', title: 'All', empty: 'Nothing coming up. Events from your other tabs show here by date.' },
  { tab: 'next-up', title: 'Next Up', empty: 'Nothing coming up. RSVP Going or Maybe to an Event and it shows here.' },
  { tab: 'invites', title: 'Invites', empty: 'No Events you\'re Invited to right now.' },
  { tab: 'hosting', title: 'Hosting', empty: 'You aren\'t hosting any Events yet. Create one from the Create tab.' },
  { tab: 'interested', title: 'Interested', empty: 'No Public Events starred Interested. Star one from its Event page.' },
  { tab: 'following', title: 'Following', empty: 'No upcoming Public Events from the Users you Follow. Follow someone from their profile.' },
  { tab: 'past', title: 'Past', empty: 'No Past Events yet. Events you were Going to or hosted show here once they end.' },
]

/**
 * Home with its All, Next Up, Invites, Hosting, Interested, Following and Past tabs. All: the Events of every tab but Past, by date; Next Up: upcoming Events the User is Going
 * or Maybe to or hosts; Invites: upcoming Events they are Invited to; Hosting: Events they host,
 * Drafts included; Interested: upcoming Public Events they starred Interested; Following: upcoming Public Events hosted by the Users they Follow; Past: Events they were
 * Going to or hosted that have ended, most recent first.
 * Refetched on focus and on switching tabs. The Notifications button carries the unread badge.
 */
export function HomeScreen() {
  const { authorizedFetch } = useSession()
  const [selectedTab, setSelectedTab] = useState<HomeTab>('all')
  const [listed, setListed] = useState<{ tab: HomeTab, events: Event[] }>()
  const [message, setMessage] = useState<string>()
  const { inbox } = useNotificationInbox()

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
        <>
          <View style={eventStyles.headerRow}>
            <ApiHealthBadge />
            <NotificationsButton unreadCount={inbox?.unreadCount ?? 0} />
          </View>
          <RecentlyViewedList />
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
          </View>
        </>
      }
      ListFooterComponent={
        <View style={{ gap: 16, marginTop: 8 }}>
          <HomeCommunitiesRow />
          <ExploreNearYouCard />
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
            <Text style={eventStyles.hint}>{eventTimeLabel(event)}</Text>
          </View>
        </Pressable>
      )}
    />
  )
}

/** Opens the Notification inbox; its badge counts the unread Notifications. */
function NotificationsButton({ unreadCount }: { unreadCount: number }) {
  const badge = formatUnreadBadge(unreadCount)
  return (
    <Pressable
      testID="home-notifications" accessibilityRole="button"
      accessibilityLabel={badge === undefined ? 'Notifications' : `Notifications, ${unreadCount} unread`}
      style={eventStyles.notificationsButton} onPress={() => router.push('/notifications')}
    >
      <Text style={eventStyles.tabText}>Notifications</Text>
      {badge !== undefined && (
        <View testID="home-unread-badge" style={eventStyles.unreadBadge}><Text style={eventStyles.unreadBadgeText}>{badge}</Text></View>
      )}
    </Pressable>
  )
}
