import { describe, expect, it } from 'vitest'
import { NOTIFICATION_KINDS, notificationInboxSchema } from './notifications.ts'

describe('NOTIFICATION_KINDS', () => {
  it('lists the kinds of Notification built so far', () => {
    expect(NOTIFICATION_KINDS).toEqual(['Event cancellation', 'Waitlist promotion', 'Approval request', 'Approval decision', 'Cohost invite', 'Auto-Reminder', 'Comment reply', 'Event change', 'Mention', 'Blast', 'Date Poll result', 'Guest invite', 'Community invite', 'Personal Reminder'])
  })
})

describe('notificationInboxSchema', () => {
  const cancellation = {
    id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
    kind: 'Event cancellation',
    eventId: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
    communityId: null,
    text: 'Rooftop drinks was cancelled',
    createdAt: '2027-01-16T00:00:00.000Z',
    readAt: null,
  }

  it('accepts an inbox of Notifications with its unread count', () => {
    const inbox = { notifications: [cancellation, { ...cancellation, readAt: '2027-01-17T00:00:00.000Z' }], unreadCount: 1 }

    expect(notificationInboxSchema.parse(inbox)).toEqual(inbox)
  })

  it('accepts a Notification about a Community instead of an Event', () => {
    const invite = { ...cancellation, kind: 'Community invite', eventId: null, communityId: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', text: 'ada added you to Book club' }

    expect(notificationInboxSchema.parse({ notifications: [invite], unreadCount: 1 }).notifications).toEqual([invite])
  })

  it('rejects a Notification of an unknown kind', () => {
    expect(notificationInboxSchema.safeParse({ notifications: [{ ...cancellation, kind: 'Push' }], unreadCount: 1 }).success).toBe(false)
  })

  it('rejects a negative unread count', () => {
    expect(notificationInboxSchema.safeParse({ notifications: [], unreadCount: -1 }).success).toBe(false)
  })
})
