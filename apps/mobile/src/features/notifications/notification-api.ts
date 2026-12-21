import { apiErrorSchema, notificationInboxSchema, type NotificationInbox } from '@partiful-clone/shared'

/** What the API made of a request: the inbox, or a message to show. */
export type NotificationApiResult = { isOk: true, inbox: NotificationInbox } | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

/** The signed-in User's Notifications, newest first, and how many are unread. `fetcher` must prove the signed-in User. */
export const fetchNotificationInbox = (apiUrl: string, fetcher: typeof fetch): Promise<NotificationApiResult> =>
  requestInbox(fetcher, `${apiUrl}/notifications`, { method: 'GET' })

/** Marks one Notification read and gives the updated inbox. */
export const markNotificationRead = (apiUrl: string, notificationId: string, fetcher: typeof fetch): Promise<NotificationApiResult> =>
  requestInbox(fetcher, `${apiUrl}/notifications/${notificationId}/read`, { method: 'POST' })

/** Marks every Notification read and gives the updated inbox. */
export const markAllNotificationsRead = (apiUrl: string, fetcher: typeof fetch): Promise<NotificationApiResult> =>
  requestInbox(fetcher, `${apiUrl}/notifications/read`, { method: 'POST' })

async function requestInbox(fetcher: typeof fetch, url: string, init: RequestInit): Promise<NotificationApiResult> {
  let answer: Response
  try {
    answer = await fetcher(url, init)
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (!answer.ok) {
    const error = apiErrorSchema.safeParse(json)
    return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
  }
  const parsed = notificationInboxSchema.safeParse(json)
  return parsed.success ? { isOk: true, inbox: parsed.data } : { isOk: false, message: UNEXPECTED }
}
