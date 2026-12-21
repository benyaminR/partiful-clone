/** The most unread Notifications the badge counts; more show as "9+". */
const MAX_BADGE_COUNT = 9

/** The unread badge's text, or `undefined` for no badge when every Notification is read. */
export function formatUnreadBadge(unreadCount: number): string | undefined {
  if (unreadCount <= 0) return undefined
  return unreadCount > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : String(unreadCount)
}
