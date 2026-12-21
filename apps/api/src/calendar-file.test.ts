import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

type AuthorizationHeaders = Record<string, string>

async function signUpHost(): Promise<AuthorizationHeaders> {
  const answer = await app.inject({
    method: 'POST',
    url: '/auth/sign-up',
    payload: { email: `host-${randomUUID()}@example.com`, password: 'correct-horse', acceptedTerms: true },
  })
  return { authorization: `Bearer ${sessionSchema.parse(answer.json()).accessToken}` }
}

const birthday = {
  title: 'Ada\'s birthday',
  startsAt: '2027-01-15T19:00:00-05:00',
  endsAt: '2027-01-15T23:30:00-05:00',
  timezone: 'America/New_York',
  locationText: 'Ada\'s place, Brooklyn',
  description: 'Cake; candles, and a long night',
}

async function createEvent(headers: AuthorizationHeaders, payload: object = birthday, { publish = true } = {}) {
  const created = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload })).json())
  if (publish) await app.inject({ method: 'POST', url: `/events/${created.id}/publish`, headers })
  return created.id
}

const downloadCalendarFile = (id: string) => app.inject({ method: 'GET', url: `/e/${id}/calendar.ics` })

/** The Calendar File's lines, unfolded, without the line endings. */
const linesOf = (body: string) => body.replace(/\r\n[ \t]/g, '').split('\r\n')

describe('GET /e/:id/calendar.ics (Calendar File)', () => {
  it('answers an iCalendar file without a signed-in User, so Google Calendar, iCal and Outlook can fetch it', async () => {
    const id = await createEvent(await signUpHost())

    const answer = await downloadCalendarFile(id)

    expect(answer.statusCode).toBe(200)
    expect(answer.headers['content-type']).toBe('text/calendar; charset=utf-8')
    expect(answer.body.endsWith('\r\n')).toBe(true)
    const lines = linesOf(answer.body)
    expect(lines[0]).toBe('BEGIN:VCALENDAR')
    expect(lines).toContain('VERSION:2.0')
    expect(lines).toContain('BEGIN:VEVENT')
    expect(lines).toContain('END:VEVENT')
    expect(lines.at(-2)).toBe('END:VCALENDAR')
  })

  it('describes the Event: its title, start and end in UTC, location, description and Event Link', async () => {
    const id = await createEvent(await signUpHost())

    const lines = linesOf((await downloadCalendarFile(id)).body)

    expect(lines).toContain(`UID:${id}@partiful-clone`)
    expect(lines).toContain('SUMMARY:Ada\'s birthday')
    expect(lines).toContain('DTSTART:20270116T000000Z')
    expect(lines).toContain('DTEND:20270116T043000Z')
    expect(lines).toContain('LOCATION:Ada\'s place\\, Brooklyn')
    expect(lines).toContain('DESCRIPTION:Cake\\; candles\\, and a long night')
    expect(lines).toContain(`URL:partiful-clone://e/${id}`)
    expect(lines).toContain('STATUS:CONFIRMED')
    expect(lines.some((line) => /^DTSTAMP:\d{8}T\d{6}Z$/.test(line))).toBe(true)
  })

  it('ends an Event without an end 6 hours after it starts', async () => {
    const id = await createEvent(await signUpHost(), { title: 'Game night', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' })

    const lines = linesOf((await downloadCalendarFile(id)).body)

    expect(lines).toContain('DTEND:20270116T060000Z')
    expect(lines.some((line) => line.startsWith('LOCATION:'))).toBe(false)
  })

  it('shows only the city of an address hidden until Going', async () => {
    const headers = await signUpHost()
    const id = await createEvent(headers, { ...birthday, locationCity: 'Brooklyn' })
    await app.inject({
      method: 'PUT', url: `/events/${id}/display-and-privacy`, headers,
      payload: { visibility: 'Private', guestListDisplay: 'All Guests', isAddressHiddenUntilGoing: true },
    })

    const lines = linesOf((await downloadCalendarFile(id)).body)

    expect(lines).toContain('LOCATION:Brooklyn')
  })

  it('marks a Cancelled Event cancelled', async () => {
    const headers = await signUpHost()
    const id = await createEvent(headers)
    await app.inject({ method: 'POST', url: `/events/${id}/cancel`, headers })

    expect(linesOf((await downloadCalendarFile(id)).body)).toContain('STATUS:CANCELLED')
  })

  it('folds lines longer than 75 octets', async () => {
    const id = await createEvent(await signUpHost(), { ...birthday, description: 'A very long description. '.repeat(10).trim() })

    const body = (await downloadCalendarFile(id)).body

    expect(body.split('\r\n').every((line) => Buffer.byteLength(line) <= 75)).toBe(true)
    expect(linesOf(body)).toContain(`DESCRIPTION:${'A very long description. '.repeat(10).trim()}`)
  })

  it('never reveals a Draft', async () => {
    const id = await createEvent(await signUpHost(), birthday, { publish: false })

    expect((await downloadCalendarFile(id)).statusCode).toBe(404)
  })

  it('answers 404 for an Event that does not exist', async () => {
    expect((await downloadCalendarFile(randomUUID())).statusCode).toBe(404)
    expect((await downloadCalendarFile('not-an-id')).statusCode).toBe(404)
  })
})
