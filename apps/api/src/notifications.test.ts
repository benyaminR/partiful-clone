import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventSchema, notificationInboxSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

type AuthorizationHeaders = Record<string, string>

async function signUpUser() {
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `user-${randomUUID()}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, headers: { authorization: `Bearer ${session.accessToken}` } }
}

/** Has a new Host publish and then cancel an Event `guest` is Going to, which notifies the Guest. */
async function cancelEventOf(guest: AuthorizationHeaders, title: string) {
  const host = await signUpUser()
  const payload = { title, startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }
  const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers: host.headers, payload })).json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers: host.headers })
  await app.inject({ method: 'POST', url: `/events/${event.id}/rsvp`, headers: guest, payload: { guestStatus: 'Going' } })
  await app.inject({ method: 'POST', url: `/events/${event.id}/cancel`, headers: host.headers })
  return event
}

const inbox = async (headers: AuthorizationHeaders) =>
  notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers })).json())

const markRead = (headers: AuthorizationHeaders, notificationId: string) =>
  app.inject({ method: 'POST', url: `/notifications/${notificationId}/read`, headers })

const markAllRead = (headers: AuthorizationHeaders) =>
  app.inject({ method: 'POST', url: '/notifications/read', headers })

const NOTIFICATION_NOT_FOUND = { error: 'notification_not_found', message: 'This Notification does not exist' }

describe('GET /notifications', () => {
  it('lists the signed-in User\'s Notifications newest first, with the unread count', async () => {
    const guest = await signUpUser()
    const first = await cancelEventOf(guest.headers, 'Picnic')
    const second = await cancelEventOf(guest.headers, 'Karaoke')

    const { notifications, unreadCount } = await inbox(guest.headers)

    expect(unreadCount).toBe(2)
    expect(notifications.map(({ eventId, text }) => ({ eventId, text }))).toEqual([
      { eventId: second.id, text: 'Karaoke was cancelled' },
      { eventId: first.id, text: 'Picnic was cancelled' },
    ])
  })

  it('rejects a signed-out request', async () => {
    expect((await app.inject({ method: 'GET', url: '/notifications' })).statusCode).toBe(401)
  })
})

describe('POST /notifications/:id/read', () => {
  it('marks one Notification read and lowers the unread count', async () => {
    const guest = await signUpUser()
    await cancelEventOf(guest.headers, 'Picnic')
    await cancelEventOf(guest.headers, 'Karaoke')
    const [newest] = (await inbox(guest.headers)).notifications

    const answer = await markRead(guest.headers, newest!.id)

    expect(answer.statusCode).toBe(200)
    const after = notificationInboxSchema.parse(answer.json())
    expect(after.unreadCount).toBe(1)
    expect(after.notifications.map(({ text, readAt }) => ({ text, isRead: readAt !== null }))).toEqual([
      { text: 'Karaoke was cancelled', isRead: true },
      { text: 'Picnic was cancelled', isRead: false },
    ])
  })

  it('keeps a Notification that is already read as it was', async () => {
    const guest = await signUpUser()
    await cancelEventOf(guest.headers, 'Picnic')
    const [notification] = (await inbox(guest.headers)).notifications
    const firstRead = notificationInboxSchema.parse((await markRead(guest.headers, notification!.id)).json())

    const secondRead = notificationInboxSchema.parse((await markRead(guest.headers, notification!.id)).json())

    expect(secondRead).toEqual(firstRead)
  })

  it('answers 404 for another User\'s Notification and leaves it unread', async () => {
    const guest = await signUpUser()
    const other = await signUpUser()
    await cancelEventOf(guest.headers, 'Picnic')
    const [notification] = (await inbox(guest.headers)).notifications

    const answer = await markRead(other.headers, notification!.id)

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual(NOTIFICATION_NOT_FOUND)
    expect((await inbox(guest.headers)).unreadCount).toBe(1)
  })

  it('answers 404 for an id that is not a Notification', async () => {
    const guest = await signUpUser()

    expect((await markRead(guest.headers, 'not-a-uuid')).json()).toEqual(NOTIFICATION_NOT_FOUND)
    expect((await markRead(guest.headers, randomUUID())).statusCode).toBe(404)
  })

  it('rejects a signed-out request', async () => {
    expect((await markRead({}, randomUUID())).statusCode).toBe(401)
  })
})

describe('POST /notifications/read', () => {
  it('marks every Notification of the signed-in User read, and no one else\'s', async () => {
    const guest = await signUpUser()
    const other = await signUpUser()
    await cancelEventOf(guest.headers, 'Picnic')
    await cancelEventOf(guest.headers, 'Karaoke')
    await cancelEventOf(other.headers, 'Brunch')

    const answer = await markAllRead(guest.headers)

    expect(answer.statusCode).toBe(200)
    const after = notificationInboxSchema.parse(answer.json())
    expect(after.unreadCount).toBe(0)
    expect(after.notifications.every(({ readAt }) => readAt !== null)).toBe(true)
    expect((await inbox(other.headers)).unreadCount).toBe(1)
  })

  it('rejects a signed-out request', async () => {
    expect((await markAllRead({})).statusCode).toBe(401)
  })
})
