import type { Notification } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { FlatList, Pressable, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { markAllNotificationsRead, markNotificationRead } from './notification-api'
import { useNotificationInbox } from './use-notification-inbox'

/**
 * The Notification inbox, newest first, unread Notifications marked. Tapping one marks it read and
 * opens its Event or Community; "Mark all read" clears the unread badge. Delivery is mocked: this is all there is.
 */
export function NotificationInboxScreen() {
  const { authorizedFetch } = useSession()
  const { inbox, setInbox, message, setMessage } = useNotificationInbox()

  async function open(notification: Notification) {
    if (notification.readAt === null) {
      const result = await markNotificationRead(API_URL, notification.id, authorizedFetch)
      if (result.isOk) setInbox(result.inbox)
      else setMessage(result.message)
    }
    if (notification.eventId !== null) router.push(`/e/${notification.eventId}`)
    else if (notification.communityId !== null) router.push(`/c/${notification.communityId}`)
  }

  async function markAllRead() {
    const result = await markAllNotificationsRead(API_URL, authorizedFetch)
    if (result.isOk) setInbox(result.inbox)
    else setMessage(result.message)
  }

  return (
    <FlatList
      contentContainerStyle={eventStyles.scroll}
      data={inbox?.notifications ?? []}
      keyExtractor={(notification) => notification.id}
      ListHeaderComponent={
        <>
          {inbox !== undefined && inbox.unreadCount > 0 && (
            <Pressable testID="notifications-mark-all-read" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={markAllRead}>
              <Text style={eventStyles.secondaryButtonText}>Mark all read</Text>
            </Pressable>
          )}
          {message !== undefined && <Text testID="notifications-message" style={eventStyles.error}>{message}</Text>}
        </>
      }
      ListEmptyComponent={inbox !== undefined ? <Text style={eventStyles.hint}>No Notifications yet.</Text> : undefined}
      renderItem={({ item: notification }) => {
        const isUnread = notification.readAt === null
        return (
          <Pressable
            testID={`notification-${notification.id}`} accessibilityRole="button"
            accessibilityHint={isUnread ? 'Unread' : undefined}
            style={[eventStyles.card, eventStyles.cardRow]} onPress={() => open(notification)}
          >
            {isUnread && <View testID={`notification-unread-${notification.id}`} style={eventStyles.unreadDot} />}
            <View style={eventStyles.cardDetails}>
              <Text style={[eventStyles.detail, isUnread && eventStyles.unreadText]}>{notification.text}</Text>
              <Text style={eventStyles.hint}>{new Date(notification.createdAt).toLocaleString()}</Text>
            </View>
          </Pressable>
        )
      }}
    />
  )
}
