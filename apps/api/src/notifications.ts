import { and, count, desc, eq, isNull, sql } from 'drizzle-orm'
import type { NotificationInbox, NotificationKind } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { notifications } from './schema.ts'

/** A database transaction, for writes that must land together. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

/** Writes one Notification per User into their inbox. Delivery is mocked: the inbox is all there is (ADR-0003). */
export async function notify(db: Database | Transaction, userIds: string[], notification: { kind: NotificationKind, eventId: string | null, text: string }): Promise<void> {
  if (userIds.length === 0) return
  await db.insert(notifications).values(userIds.map((userId) => ({ userId, ...notification })))
}

/** The User's Notifications, newest first, and how many are unread. */
export async function readNotificationInbox(db: Database, userId: string): Promise<NotificationInbox> {
  const rows = await db.select().from(notifications)
    .where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt), desc(notifications.id))
  const [unread] = await db.select({ unread: count() }).from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
  return {
    notifications: rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      eventId: row.eventId,
      text: row.text,
      createdAt: row.createdAt.toISOString(),
      readAt: row.readAt?.toISOString() ?? null,
    })),
    unreadCount: unread?.unread ?? 0,
  }
}

/** Marks the User's unread Notifications read: the one with `notificationId`, or all of them. */
export async function markNotificationsRead(db: Database, userId: string, notificationId?: string): Promise<void> {
  await db.update(notifications).set({ readAt: sql`now()` }).where(and(
    eq(notifications.userId, userId),
    isNull(notifications.readAt),
    notificationId === undefined ? undefined : eq(notifications.id, notificationId),
  ))
}

/** Whether the Notification with `notificationId` is in the User's inbox. */
export async function isInInbox(db: Database, userId: string, notificationId: string): Promise<boolean> {
  const [row] = await db.select({ id: notifications.id }).from(notifications)
    .where(and(eq(notifications.id, notificationId), eq(notifications.userId, userId)))
  return row !== undefined
}
