import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { calendarSyncSchema, eventSchema, sessionSchema } from '@partiful-clone/shared'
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

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

async function createEvent(headers: AuthorizationHeaders, payload: object = rooftop, { publish = true } = {}) {
  const created = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload })).json())
  if (publish) await app.inject({ method: 'POST', url: `/events/${created.id}/publish`, headers })
  return created.id
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const readCalendarSync = async (headers: AuthorizationHeaders) =>
  calendarSyncSchema.parse((await app.inject({ method: 'GET', url: '/me/calendar-sync', headers })).json())

const regenerateCalendarSync = (headers: AuthorizationHeaders) =>
  app.inject({ method: 'POST', url: '/me/calendar-sync/regenerate', headers })

const downloadFeed = (feedPath: string) => app.inject({ method: 'GET', url: feedPath })

/** The feed's lines, unfolded, without the line endings. */
const linesOf = (body: string) => body.replace(/\r\n[ \t]/g, '').split('\r\n')

/** The Event ids the feed lists, from its VEVENTs' UIDs. */
const eventIdsIn = (body: string) =>
  linesOf(body).filter((line) => line.startsWith('UID:')).map((line) => line.slice('UID:'.length).replace('@partiful-clone', ''))

describe('GET /me/calendar-sync', () => {
  it('gives the signed-in User a secret Calendar Sync Feed path of their own, the same each time', async () => {
    const ada = await signUpUser()
    const grace = await signUpUser()

    const first = await readCalendarSync(ada.headers)

    expect(first.feedPath).toMatch(/^\/calendar-sync\/[A-Za-z0-9_-]{32,}\/calendar\.ics$/)
    expect(await readCalendarSync(ada.headers)).toEqual(first)
    expect((await readCalendarSync(grace.headers)).feedPath).not.toBe(first.feedPath)
  })

  it('answers 401 without a signed-in User', async () => {
    expect((await app.inject({ method: 'GET', url: '/me/calendar-sync' })).statusCode).toBe(401)
  })
})

describe('GET /calendar-sync/:token/calendar.ics (Calendar Sync Feed)', () => {
  it('answers an iCalendar file without a signed-in User, so Google Calendar, iCal and Outlook can subscribe to it', async () => {
    const ada = await signUpUser()
    const { feedPath } = await readCalendarSync(ada.headers)

    const answer = await downloadFeed(feedPath)

    expect(answer.statusCode).toBe(200)
    expect(answer.headers['content-type']).toBe('text/calendar; charset=utf-8')
    const lines = linesOf(answer.body)
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(lines).toContain('VERSION:2.0')
    expect(lines.at(-2)).toBe('END:VCALENDAR')
  })

  it('lists the Events the User is Going to or Hosting, and no others', async () => {
    const ada = await signUpUser()
    const host = await signUpUser()
    const hosting = await createEvent(ada.headers, { ...rooftop, title: 'Ada\'s birthday' })
    const going = await createEvent(host.headers, { ...rooftop, title: 'Game night' })
    const maybe = await createEvent(host.headers)
    const cantGo = await createEvent(host.headers)
    const notInvited = await createEvent(host.headers)
    await rsvp(ada.headers, going, 'Going')
    await rsvp(ada.headers, maybe, 'Maybe')
    await rsvp(ada.headers, cantGo, 'Can\'t Go')

    const body = (await downloadFeed((await readCalendarSync(ada.headers)).feedPath)).body

    expect(eventIdsIn(body).sort()).toEqual([hosting, going].sort())
    expect(eventIdsIn(body)).not.toContain(notInvited)
    const lines = linesOf(body)
    expect(lines).toContain('SUMMARY:Ada\'s birthday')
    expect(lines).toContain('SUMMARY:Game night')
    expect(lines).toContain('DTSTART:20270116T000000Z')
    expect(lines).toContain('DTEND:20270116T060000Z')
  })

  it('follows the User\'s RSVPs: an Event joins the feed when they go Going and leaves it when they no longer are', async () => {
    const ada = await signUpUser()
    const host = await signUpUser()
    const id = await createEvent(host.headers)
    const { feedPath } = await readCalendarSync(ada.headers)

    expect(eventIdsIn((await downloadFeed(feedPath)).body)).toEqual([])
    await rsvp(ada.headers, id, 'Going')
    expect(eventIdsIn((await downloadFeed(feedPath)).body)).toEqual([id])
    await rsvp(ada.headers, id, 'Can\'t Go')
    expect(eventIdsIn((await downloadFeed(feedPath)).body)).toEqual([])
  })

  it('lists the Events the User Cohosts', async () => {
    const ada = await signUpUser()
    const host = await signUpUser()
    const id = await createEvent(host.headers)
    await rsvp(ada.headers, id, 'Maybe')
    await app.inject({ method: 'POST', url: `/events/${id}/cohosts`, headers: host.headers, payload: { userId: ada.user.id } })

    expect(eventIdsIn((await downloadFeed((await readCalendarSync(ada.headers)).feedPath)).body)).toEqual([id])
  })

  it('never lists a Draft', async () => {
    const ada = await signUpUser()
    await createEvent(ada.headers, rooftop, { publish: false })

    expect(eventIdsIn((await downloadFeed((await readCalendarSync(ada.headers)).feedPath)).body)).toEqual([])
  })

  it('keeps a Cancelled Event, marked cancelled, so subscribed calendars drop it', async () => {
    const ada = await signUpUser()
    const id = await createEvent(ada.headers)
    await app.inject({ method: 'POST', url: `/events/${id}/cancel`, headers: ada.headers })

    const body = (await downloadFeed((await readCalendarSync(ada.headers)).feedPath)).body

    expect(eventIdsIn(body)).toEqual([id])
    expect(linesOf(body)).toContain('STATUS:CANCELLED')
  })

  it('shows the full address of an Event whose address is hidden until Going, since its User is Going', async () => {
    const ada = await signUpUser()
    const host = await signUpUser()
    const id = await createEvent(host.headers, { ...rooftop, locationText: '1 Main St, Brooklyn', locationCity: 'Brooklyn' })
    await app.inject({
      method: 'PUT', url: `/events/${id}/display-and-privacy`, headers: host.headers,
      payload: { visibility: 'Private', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: true },
    })
    await rsvp(ada.headers, id, 'Going')

    const lines = linesOf((await downloadFeed((await readCalendarSync(ada.headers)).feedPath)).body)

    expect(lines).toContain('LOCATION:1 Main St\\, Brooklyn')
  })

  it('answers 404 for a token that names no feed', async () => {
    expect((await downloadFeed('/calendar-sync/not-a-token/calendar.ics')).statusCode).toBe(404)
  })
})

describe('POST /me/calendar-sync/regenerate', () => {
  it('gives the User a new Calendar Sync Feed path and ends the old one', async () => {
    const ada = await signUpUser()
    const id = await createEvent(ada.headers)
    const old = await readCalendarSync(ada.headers)

    const answer = await regenerateCalendarSync(ada.headers)

    expect(answer.statusCode).toBe(200)
    const regenerated = calendarSyncSchema.parse(answer.json())
    expect(regenerated.feedPath).toMatch(/^\/calendar-sync\/[A-Za-z0-9_-]{32,}\/calendar\.ics$/)
    expect(regenerated.feedPath).not.toBe(old.feedPath)
    expect(await readCalendarSync(ada.headers)).toEqual(regenerated)
    expect((await downloadFeed(old.feedPath)).statusCode).toBe(404)
    expect(eventIdsIn((await downloadFeed(regenerated.feedPath)).body)).toEqual([id])
  })

  it('answers 401 without a signed-in User', async () => {
    expect((await regenerateCalendarSync({})).statusCode).toBe(401)
  })
})
