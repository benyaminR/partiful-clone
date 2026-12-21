import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventPageSchema, eventSchema, sessionSchema } from '@partiful-clone/shared'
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

async function createPublishedEvent(headers: AuthorizationHeaders, settings: object = {}) {
  const answer = await app.inject({ method: 'POST', url: '/events', headers, payload: { ...rooftop, ...settings } })
  const event = eventSchema.parse(answer.json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const saveTicketTiers = (headers: AuthorizationHeaders, eventId: string, ticketTiers: object[]) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/ticket-tiers`, headers, payload: { ticketTiers } })

const checkOut = (headers: AuthorizationHeaders, eventId: string, ticketTierId: string, quantity: number) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/tickets`, headers, payload: { ticketTierId, quantity } })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

const generalAdmission = { name: 'General admission', priceCents: 2500, currency: 'USD', quantity: 50 }
const vip = { name: 'VIP', priceCents: 8000, currency: 'USD', quantity: 5 }

describe('Ticket Tiers', () => {
  it('gives a new Event no Ticket Tiers, so it is not ticketed', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect(await viewEventPage(host.headers, event.id)).toMatchObject({ ticketTiers: [], viewerTicketCount: 0 })
  })

  it('keeps the Ticket Tiers a Host defines, in their order, with every Ticket left', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await saveTicketTiers(host.headers, event.id, [generalAdmission, vip])

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json()).ticketTiers).toEqual([
      { id: expect.any(String), ...generalAdmission, ticketsLeft: 50 },
      { id: expect.any(String), ...vip, ticketsLeft: 5 },
    ])
  })

  it('shows Guests the Event\'s Ticket Tiers', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await saveTicketTiers(host.headers, event.id, [vip])

    expect((await viewEventPage(guest.headers, event.id)).ticketTiers).toEqual([{ id: expect.any(String), ...vip, ticketsLeft: 5 }])
  })

  it('lets a Host rename, reprice and remove Ticket Tiers, keeping each kept one\'s id', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const [kept] = eventPageSchema.parse((await saveTicketTiers(host.headers, event.id, [generalAdmission, vip])).json()).ticketTiers

    const answer = await saveTicketTiers(host.headers, event.id, [{ ...generalAdmission, id: kept!.id, name: 'Early bird', priceCents: 1500, currency: 'EUR' }])

    expect(eventPageSchema.parse(answer.json()).ticketTiers).toEqual([
      { id: kept!.id, name: 'Early bird', priceCents: 1500, currency: 'EUR', quantity: 50, ticketsLeft: 50 },
    ])
  })

  it('lets a Cohost define Ticket Tiers', async () => {
    const host = await signUpUser()
    const cohost = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    await app.inject({ method: 'POST', url: `/events/${event.id}/rsvp`, headers: cohost.headers, payload: { guestStatus: 'Going' } })
    await app.inject({ method: 'POST', url: `/events/${event.id}/cohosts`, headers: host.headers, payload: { userId: cohost.user.id } })

    expect((await saveTicketTiers(cohost.headers, event.id, [vip])).statusCode).toBe(200)
  })

  it('refuses Ticket Tiers from a Guest', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await saveTicketTiers(guest.headers, event.id, [vip])

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })
    expect((await viewEventPage(host.headers, event.id)).ticketTiers).toEqual([])
  })

  it('rejects a Ticket Tier without a name', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await saveTicketTiers(host.headers, event.id, [{ ...vip, name: '' }])

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Name the Ticket Tier' })
  })

  it('rejects an id that is not one of the Event\'s Ticket Tiers', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await saveTicketTiers(host.headers, event.id, [{ ...vip, id: randomUUID() }])

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'ticket_tier_not_found', message: 'This Ticket Tier does not exist' })
  })
})

/** Creates a Published Event with `tiers` and gives it with the Ticket Tiers' ids. */
async function createTicketedEvent(headers: AuthorizationHeaders, tiers: object[], settings: object = {}) {
  const event = await createPublishedEvent(headers, settings)
  const page = eventPageSchema.parse((await saveTicketTiers(headers, event.id, tiers)).json())
  return { event, tierIds: page.ticketTiers.map(({ id }) => id) }
}

describe('Ticket checkout', () => {
  it('issues the Tickets a User buys and makes them Going (ADR-0003: it always succeeds)', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [generalAdmission])

    const answer = await checkOut(buyer.headers, event.id, tierId!, 2)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json())).toMatchObject({
      viewerGuestStatus: 'Going',
      viewerTicketCount: 2,
      ticketTiers: [{ id: tierId, ticketsLeft: 48 }],
    })
  })

  it('adds the Tickets of a second checkout to those the buyer holds', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [generalId, vipId] } = await createTicketedEvent(host.headers, [generalAdmission, vip])
    await checkOut(buyer.headers, event.id, generalId!, 1)

    const answer = await checkOut(buyer.headers, event.id, vipId!, 2)

    expect(eventPageSchema.parse(answer.json())).toMatchObject({
      viewerGuestStatus: 'Going',
      viewerTicketCount: 3,
      ticketTiers: [{ ticketsLeft: 49 }, { ticketsLeft: 3 }],
    })
  })

  it('makes a buyer who had RSVP\'d Can\'t Go Going', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [vip])
    await app.inject({ method: 'POST', url: `/events/${event.id}/rsvp`, headers: buyer.headers, payload: { guestStatus: 'Can\'t Go' } })

    await checkOut(buyer.headers, event.id, tierId!, 1)

    expect((await viewEventPage(buyer.headers, event.id)).viewerGuestStatus).toBe('Going')
  })

  it('makes the buyer Going without a Host\'s approval on an Event that requires Guest Approval', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [vip], { requiresGuestApproval: true })

    await checkOut(buyer.headers, event.id, tierId!, 1)

    expect((await viewEventPage(buyer.headers, event.id)).viewerGuestStatus).toBe('Going')
  })

  it('refuses a sold-out Ticket Tier and issues no Ticket', async () => {
    const host = await signUpUser()
    const first = await signUpUser()
    const latecomer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [{ ...vip, quantity: 2 }])
    await checkOut(first.headers, event.id, tierId!, 2)

    const answer = await checkOut(latecomer.headers, event.id, tierId!, 1)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'sold_out', message: 'This Ticket Tier is sold out' })
    expect(await viewEventPage(latecomer.headers, event.id)).toMatchObject({ viewerGuestStatus: null, viewerTicketCount: 0, ticketTiers: [{ ticketsLeft: 0 }] })
  })

  it('sells the other Ticket Tiers when one is sold out', async () => {
    const host = await signUpUser()
    const first = await signUpUser()
    const latecomer = await signUpUser()
    const { event, tierIds: [vipId, generalId] } = await createTicketedEvent(host.headers, [{ ...vip, quantity: 1 }, generalAdmission])
    await checkOut(first.headers, event.id, vipId!, 1)

    const answer = await checkOut(latecomer.headers, event.id, generalId!, 1)

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json()).ticketTiers).toMatchObject([{ ticketsLeft: 0 }, { ticketsLeft: 49 }])
  })

  it('refuses more Tickets than the Ticket Tier has left', async () => {
    const host = await signUpUser()
    const first = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [vip])
    await checkOut(first.headers, event.id, tierId!, 3)

    const answer = await checkOut(buyer.headers, event.id, tierId!, 3)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'not_enough_tickets', message: 'Only 2 Tickets left in this Ticket Tier' })
    expect((await viewEventPage(buyer.headers, event.id)).viewerTicketCount).toBe(0)
  })

  it('sells the last Tickets of a Ticket Tier', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [vip])

    const answer = await checkOut(buyer.headers, event.id, tierId!, 5)

    expect(eventPageSchema.parse(answer.json()).ticketTiers).toMatchObject([{ ticketsLeft: 0 }])
  })

  it('never sells more Tickets than a Ticket Tier has when buyers check out at once', async () => {
    const host = await signUpUser()
    const buyers = await Promise.all([1, 2, 3, 4].map(() => signUpUser()))
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [{ ...vip, quantity: 3 }])

    const answers = await Promise.all(buyers.map((buyer) => checkOut(buyer.headers, event.id, tierId!, 1)))

    expect(answers.map(({ statusCode }) => statusCode).sort()).toEqual([200, 200, 200, 409])
    expect((await viewEventPage(host.headers, event.id)).ticketTiers).toMatchObject([{ ticketsLeft: 0 }])
  })

  it.each([0, 11])('rejects buying %i Tickets at once', async (quantity) => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [generalAdmission])

    const answer = await checkOut(buyer.headers, event.id, tierId!, quantity)

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toMatchObject({ error: 'invalid_request' })
  })

  it('refuses a Ticket Tier of another Event', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event } = await createTicketedEvent(host.headers, [generalAdmission])
    const { tierIds: [otherTierId] } = await createTicketedEvent(host.headers, [vip])

    const answer = await checkOut(buyer.headers, event.id, otherTierId!, 1)

    expect(answer.statusCode).toBe(404)
    expect(answer.json()).toEqual({ error: 'ticket_tier_not_found', message: 'This Ticket Tier does not exist' })
  })

  it('refuses a checkout when the buyer does not fit the Event\'s Capacity', async () => {
    const host = await signUpUser()
    const going = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [generalAdmission], { capacity: 1 })
    await checkOut(going.headers, event.id, tierId!, 1)

    const answer = await checkOut(buyer.headers, event.id, tierId!, 1)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'event_full', message: 'Event is full' })
    expect((await viewEventPage(buyer.headers, event.id)).viewerTicketCount).toBe(0)
  })

  it('refuses a checkout once the Event accepts no RSVPs', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [generalAdmission])
    await app.inject({ method: 'POST', url: `/events/${event.id}/cancel`, headers: host.headers })

    const answer = await checkOut(buyer.headers, event.id, tierId!, 1)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'rsvps_closed', message: 'This Event isn\'t accepting RSVPs' })
  })

  it('refuses a checkout from a Guest the Host declined', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [generalAdmission], { requiresGuestApproval: true })
    await app.inject({ method: 'POST', url: `/events/${event.id}/rsvp`, headers: buyer.headers, payload: { guestStatus: 'Going' } })
    await app.inject({ method: 'POST', url: `/events/${event.id}/guests/${buyer.user.id}/decline`, headers: host.headers })

    const answer = await checkOut(buyer.headers, event.id, tierId!, 1)

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'declined', message: 'The Host declined your RSVP' })
  })
})

describe('Ticket Tiers with Tickets sold', () => {
  it('lets a Host raise a Ticket Tier\'s quantity, adding Tickets left', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [vip])
    await checkOut(buyer.headers, event.id, tierId!, 5)

    const answer = await saveTicketTiers(host.headers, event.id, [{ ...vip, id: tierId, quantity: 8 }])

    expect(eventPageSchema.parse(answer.json()).ticketTiers).toMatchObject([{ id: tierId, quantity: 8, ticketsLeft: 3 }])
  })

  it('refuses a quantity below the Tickets a Ticket Tier already sold', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [vip])
    await checkOut(buyer.headers, event.id, tierId!, 3)

    const answer = await saveTicketTiers(host.headers, event.id, [{ ...vip, id: tierId, quantity: 2 }])

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'quantity_below_sold', message: 'VIP already sold 3 Tickets: its quantity can\'t be below that' })
    expect((await viewEventPage(host.headers, event.id)).ticketTiers).toMatchObject([{ quantity: 5, ticketsLeft: 2 }])
  })

  it('refuses to remove a Ticket Tier that sold Tickets', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [generalId, vipId] } = await createTicketedEvent(host.headers, [generalAdmission, vip])
    await checkOut(buyer.headers, event.id, vipId!, 1)

    const answer = await saveTicketTiers(host.headers, event.id, [{ ...generalAdmission, id: generalId }])

    expect(answer.statusCode).toBe(409)
    expect(answer.json()).toEqual({ error: 'ticket_tier_has_tickets', message: 'VIP already sold Tickets, so it can\'t be removed' })
    expect((await viewEventPage(host.headers, event.id)).ticketTiers).toHaveLength(2)
  })

  it('deletes a ticketed Event with its Ticket Tiers and Tickets', async () => {
    const host = await signUpUser()
    const buyer = await signUpUser()
    const { event, tierIds: [tierId] } = await createTicketedEvent(host.headers, [vip])
    await checkOut(buyer.headers, event.id, tierId!, 1)

    const answer = await app.inject({ method: 'DELETE', url: `/events/${event.id}`, headers: host.headers })

    expect(answer.statusCode).toBe(204)
  })
})
