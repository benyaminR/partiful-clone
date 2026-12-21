import { formatUnreadBadge } from './unread-badge'

describe('formatUnreadBadge', () => {
  it('shows no badge when every Notification is read', () => {
    expect(formatUnreadBadge(0)).toBeUndefined()
  })

  it.each([[1, '1'], [9, '9']])('shows %i unread Notifications as %j', (unreadCount, badge) => {
    expect(formatUnreadBadge(unreadCount)).toBe(badge)
  })

  it.each([10, 250])('caps %i unread Notifications at "9+"', (unreadCount) => {
    expect(formatUnreadBadge(unreadCount)).toBe('9+')
  })
})
