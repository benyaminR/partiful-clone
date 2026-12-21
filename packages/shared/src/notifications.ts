import { z } from 'zod'

/** What a Notification is about. Each later Unit adds the kinds it creates (SPEC 2.6). */
export const NOTIFICATION_KINDS = ['Event cancellation', 'Waitlist promotion', 'Approval request', 'Approval decision', 'Cohost invite', 'Auto-Reminder', 'Comment reply', 'Event change', 'Mention', 'Blast', 'Date Poll result', 'Guest invite', 'Community invite', 'Personal Reminder'] as const

export const notificationKindSchema = z.enum(NOTIFICATION_KINDS)

export type NotificationKind = z.infer<typeof notificationKindSchema>

/** An entry in a User's in-app inbox (ADR-0003: delivery is mocked). */
export const notificationSchema = z.object({
  id: z.uuid(),
  kind: notificationKindSchema,
  /** The Event the Notification is about, opened when the User taps it. */
  eventId: z.uuid().nullable(),
  /** The Community the Notification is about, opened when the User taps it. */
  communityId: z.uuid().nullable(),
  text: z.string(),
  createdAt: z.iso.datetime(),
  /** `null` until the User reads it. */
  readAt: z.iso.datetime().nullable(),
})

export type Notification = z.infer<typeof notificationSchema>

/** `GET /notifications`: the signed-in User's Notifications, newest first, and how many are unread. */
export const notificationInboxSchema = z.object({
  notifications: z.array(notificationSchema),
  unreadCount: z.number().int().nonnegative(),
})

export type NotificationInbox = z.infer<typeof notificationInboxSchema>
