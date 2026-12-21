import type { EventStatus, Visibility } from '@partiful-clone/shared'

/** Whether the Event page offers Remind me (a Personal Reminder): only on a Published Public Event with a date that has not started. */
export const offersRemindMe = (
  event: { status: EventStatus, visibility: Visibility, startsAt: string, isDateTbd: boolean },
  now: Date,
): boolean =>
  event.status === 'Published' && event.visibility === 'Public' && !event.isDateTbd && new Date(event.startsAt) > now
