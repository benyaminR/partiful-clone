import { randomInt, randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventPageSchema, eventSchema, invitePickerSchema, notificationInboxSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'
import { createObjectStorage } from './object-storage.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql, objectStorage: createObjectStorage(inject('objectStorage')) })

afterAll(async () => {
  await app.close()
  await sql.end()
})

type AuthorizationHeaders = Record<string, string>

/** A US phone number no other test uses, as its ten national digits. */
const newNationalNumber = () => `${randomInt(2, 10)}${String(randomInt(0, 1_000_000_000)).padStart(9, '0')}`

/** Signs up a User whose display name sorts after `prefix`'s, with the phone number `+1{nationalNumber}` if given. */
async function signUpUser(prefix = 'user', nationalNumber?: string) {
  const email = `${prefix}-${randomUUID()}@example.com`
  const answer = await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: 'correct-horse', acceptedTerms: true } })
  const session = sessionSchema.parse(answer.json())
  const headers = { authorization: `Bearer ${session.accessToken}` }
  if (nationalNumber !== undefined) {
    await app.inject({ method: 'PATCH', url: '/me/profile', headers, payload: { phone: `+1${nationalNumber}` } })
  }
  return { user: session.user, displayName: email.slice(0, email.indexOf('@')), headers }
}

const matchContacts = (headers: AuthorizationHeaders, phoneNumbers: unknown) =>
  app.inject({ method: 'PUT', url: '/me/contact-matches', headers, payload: { phoneNumbers } })

const rooftop = { title: 'Rooftop drinks', startsAt: '2027-01-15T19:00:00-05:00', timezone: 'America/New_York' }

async function createPublishedEvent(headers: AuthorizationHeaders) {
  const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: rooftop })).json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const rsvp = (headers: AuthorizationHeaders, eventId: string, guestStatus: string) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload: { guestStatus } })

const invitePicker = async (headers: AuthorizationHeaders, eventId: string) =>
  invitePickerSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}/mutuals`, headers })).json())

describe('PUT /me/contact-matches', () => {
  it('lists the Users whose phone number is one of the contacts\', however the contact wrote it, by display name', async () => {
    const viewer = await signUpUser()
    const [amyNumber, zedNumber] = [newNationalNumber(), newNationalNumber()]
    const zed = await signUpUser('zed', zedNumber)
    const amy = await signUpUser('amy', amyNumber)
    await signUpUser('not-a-contact', newNationalNumber())

    const zedWritten = `(${zedNumber.slice(0, 3)}) ${zedNumber.slice(3, 6)}-${zedNumber.slice(6)}`
    const answer = await matchContacts(viewer.headers, [zedWritten, `+1 ${amyNumber}`])

    expect(answer.statusCode).toBe(200)
    expect(answer.json()).toEqual({
      contactMatches: [
        { id: amy.user.id, displayName: amy.displayName },
        { id: zed.user.id, displayName: zed.displayName },
      ],
    })
  })

  it('never gives back a phone number, matched or not', async () => {
    const viewer = await signUpUser()
    const matchedNumber = newNationalNumber()
    const unmatchedNumber = newNationalNumber()
    await signUpUser('matched', matchedNumber)

    const answer = await matchContacts(viewer.headers, [`+1${matchedNumber}`, `+1${unmatchedNumber}`, 'not a number'])

    expect(answer.body).not.toContain(matchedNumber)
    expect(answer.body).not.toContain(unmatchedNumber)
    expect(answer.body).not.toContain('not a number')
  })

  it('leaves out the User themself', async () => {
    const number = newNationalNumber()
    const viewer = await signUpUser('viewer', number)

    expect((await matchContacts(viewer.headers, [`+1${number}`])).json()).toEqual({ contactMatches: [] })
  })

  it('rejects a request without phone numbers', async () => {
    const viewer = await signUpUser()

    expect((await matchContacts(viewer.headers, 'everyone')).statusCode).toBe(400)
  })

  it('needs a signed-in User', async () => {
    expect((await app.inject({ method: 'PUT', url: '/me/contact-matches', payload: { phoneNumbers: [] } })).statusCode).toBe(401)
  })
})

describe('Contact Matches in the Invite Picker', () => {
  it('lists the Host\'s Contact Matches who are not yet Guests of the Event', async () => {
    const host = await signUpUser()
    const [amyNumber, goingNumber] = [newNationalNumber(), newNationalNumber()]
    const amy = await signUpUser('amy', amyNumber)
    const alreadyGoing = await signUpUser('going', goingNumber)
    await matchContacts(host.headers, [`+1${amyNumber}`, `+1${goingNumber}`])
    const event = await createPublishedEvent(host.headers)
    await rsvp(alreadyGoing.headers, event.id, 'Going')

    expect((await invitePicker(host.headers, event.id)).contactMatches).toEqual([{ id: amy.user.id, displayName: amy.displayName }])
  })

  it('lists a Contact Match who is also a Mutual only as a Mutual', async () => {
    const host = await signUpUser()
    const number = newNationalNumber()
    const mutual = await signUpUser('mutual', number)
    const earlier = await createPublishedEvent((await signUpUser()).headers)
    await rsvp(host.headers, earlier.id, 'Going')
    await rsvp(mutual.headers, earlier.id, 'Going')
    await matchContacts(host.headers, [`+1${number}`])
    const event = await createPublishedEvent(host.headers)

    expect(await invitePicker(host.headers, event.id)).toEqual({
      mutuals: [{ id: mutual.user.id, displayName: mutual.displayName }],
      contactMatches: [],
    })
  })

  it('keeps only the Contact Matches of the latest Contact Matching', async () => {
    const host = await signUpUser()
    const [removedNumber, keptNumber] = [newNationalNumber(), newNationalNumber()]
    await signUpUser('removed', removedNumber)
    const kept = await signUpUser('kept', keptNumber)
    await matchContacts(host.headers, [`+1${removedNumber}`])
    await matchContacts(host.headers, [`+1${keptNumber}`])
    const event = await createPublishedEvent(host.headers)

    expect((await invitePicker(host.headers, event.id)).contactMatches).toEqual([{ id: kept.user.id, displayName: kept.displayName }])
  })

  it('makes an invited Contact Match Invited and notifies them', async () => {
    const host = await signUpUser()
    const number = newNationalNumber()
    const contact = await signUpUser('contact', number)
    await matchContacts(host.headers, [`+1${number}`])
    const event = await createPublishedEvent(host.headers)

    const answer = await app.inject({ method: 'POST', url: `/events/${event.id}/invites`, headers: host.headers, payload: { userIds: [contact.user.id] } })

    expect(answer.statusCode).toBe(200)
    expect(invitePickerSchema.parse(answer.json()).contactMatches).toEqual([])
    const eventPage = eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${event.id}`, headers: contact.headers })).json())
    expect(eventPage.viewerGuestStatus).toBe('Invited')
    const notifications = notificationInboxSchema.parse((await app.inject({ method: 'GET', url: '/notifications', headers: contact.headers })).json())
    expect(notifications.notifications).toMatchObject([{ kind: 'Guest invite', eventId: event.id, text: `${host.displayName} invited you to Rooftop drinks` }])
  })
})
