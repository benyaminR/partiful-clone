import { and, asc, count, eq, notInArray } from 'drizzle-orm'
import type { TicketCheckoutRequest, TicketTier, TicketTiersRequest } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { countSpotsLeft, lockEvent, readGuest, upsertGuest } from './guests.ts'
import type { Transaction } from './notifications.ts'
import { ticketTiers, tickets } from './schema.ts'

/** The Event's Ticket Tiers in the order the Host put them, each with the Tickets it has left. */
export async function readTicketTiers(db: Database | Transaction, eventId: string): Promise<TicketTier[]> {
  const rows = await db.select({
    id: ticketTiers.id,
    name: ticketTiers.name,
    priceCents: ticketTiers.priceCents,
    currency: ticketTiers.currency,
    quantity: ticketTiers.quantity,
    ticketsSold: count(tickets.id),
  }).from(ticketTiers)
    .leftJoin(tickets, eq(tickets.ticketTierId, ticketTiers.id))
    .where(eq(ticketTiers.eventId, eventId))
    .groupBy(ticketTiers.id)
    .orderBy(asc(ticketTiers.position))
  return rows.map(({ ticketsSold, ...tier }) => ({ ...tier, ticketsLeft: Math.max(0, tier.quantity - ticketsSold) }))
}

/** How many Tickets the User bought for the Event. */
export async function countTicketsOf(db: Database, eventId: string, userId: string): Promise<number> {
  const [held] = await db.select({ tickets: count() }).from(tickets).where(and(eq(tickets.eventId, eventId), eq(tickets.userId, userId)))
  return held?.tickets ?? 0
}

/**
 * What became of a Host's Ticket Tiers: saved, or refused because one of their ids is not one of the Event's Ticket
 * Tiers, a Ticket Tier's quantity is below the Tickets it sold, or a Ticket Tier left out sold Tickets.
 */
export type SaveTicketTiersOutcome =
  | { kind: 'Saved' }
  | { kind: 'Ticket Tier not found' }
  | { kind: 'Quantity below sold', name: string, ticketsSold: number }
  | { kind: 'Ticket Tier has Tickets', name: string }

/**
 * Replaces the Event's Ticket Tiers with `request`'s, in its order: a Ticket Tier with an `id` changes that one, one
 * without is added, and the Event's Ticket Tiers left out are removed. Sold Tickets stay valid: a Ticket Tier keeps at
 * least the quantity it sold, and one that sold any can't be removed.
 */
export async function saveTicketTiers(db: Database, eventId: string, request: TicketTiersRequest): Promise<SaveTicketTiersOutcome> {
  return db.transaction(async (tx) => {
    await lockEvent(tx, eventId)
    const existing = new Map((await readTicketTiers(tx, eventId)).map((tier) => [tier.id, { name: tier.name, ticketsSold: tier.quantity - tier.ticketsLeft }]))
    for (const { id, quantity } of request.ticketTiers) {
      if (id === undefined) continue
      const sold = existing.get(id)
      if (sold === undefined) return { kind: 'Ticket Tier not found' }
      if (quantity < sold.ticketsSold) return { kind: 'Quantity below sold', ...sold }
    }
    const keptIds = request.ticketTiers.flatMap(({ id }) => id === undefined ? [] : [id])
    const removedWithTickets = [...existing.entries()].find(([id, { ticketsSold }]) => !keptIds.includes(id) && ticketsSold > 0)
    if (removedWithTickets !== undefined) return { kind: 'Ticket Tier has Tickets', name: removedWithTickets[1].name }

    await tx.delete(ticketTiers).where(and(eq(ticketTiers.eventId, eventId), keptIds.length === 0 ? undefined : notInArray(ticketTiers.id, keptIds)))
    for (const [position, { id, ...tier }] of request.ticketTiers.entries()) {
      if (id === undefined) await tx.insert(ticketTiers).values({ ...tier, eventId, position })
      else await tx.update(ticketTiers).set({ ...tier, position }).where(eq(ticketTiers.id, id))
    }
    return { kind: 'Saved' }
  })
}

/**
 * What became of a mock checkout: Tickets issued, or turned away because the Ticket Tier is not the Event's, has fewer
 * Tickets left than asked for (none: sold out), a Host declined the buyer, or the buyer does not fit the Capacity.
 */
export type CheckoutOutcome =
  | { kind: 'Issued' }
  | { kind: 'Ticket Tier not found' }
  | { kind: 'Sold out' }
  | { kind: 'Not enough Tickets', ticketsLeft: number }
  | { kind: 'Declined' }
  | { kind: 'Event is full' }

/**
 * The mock checkout (ADR-0003): it always succeeds, so it issues `quantity` Tickets of the Ticket Tier to the User
 * and makes them Going (SPEC 2.2), with no Host's approval, as long as the Ticket Tier has the Tickets left and the
 * buyer, with their Plus Ones, fits the Event's Capacity.
 */
export async function checkOutTickets(db: Database, { eventId, userId, ticketTierId, quantity }: { eventId: string, userId: string } & TicketCheckoutRequest): Promise<CheckoutOutcome> {
  return db.transaction(async (tx) => {
    // Checkouts of the Event are made one at a time, so a Ticket Tier never sells more Tickets than it has.
    const event = await lockEvent(tx, eventId)
    const tier = (await readTicketTiers(tx, eventId)).find(({ id }) => id === ticketTierId)
    const shortage = refuseQuantity(tier, quantity)
    if (shortage !== undefined) return shortage

    const previous = await readGuest(tx, eventId, userId)
    if (previous?.status === 'Declined') return { kind: 'Declined' }
    const plusOnes = previous?.plusOnes ?? 0
    if (previous?.status !== 'Going') {
      const spotsLeft = await countSpotsLeft(tx, event, userId)
      if (spotsLeft !== null && 1 + plusOnes > spotsLeft) return { kind: 'Event is full' }
    }

    await tx.insert(tickets).values(Array.from({ length: quantity }, () => ({ ticketTierId, eventId, userId })))
    await upsertGuest(tx, { eventId, userId, status: 'Going', rsvpGuestStatus: null, plusOnes })
    return { kind: 'Issued' }
  })
}

/** Why the Ticket Tier can't sell `quantity` Tickets, or `undefined` when it can. */
function refuseQuantity(tier: TicketTier | undefined, quantity: number): CheckoutOutcome | undefined {
  if (tier === undefined) return { kind: 'Ticket Tier not found' }
  if (tier.ticketsLeft === 0) return { kind: 'Sold out' }
  if (quantity > tier.ticketsLeft) return { kind: 'Not enough Tickets', ticketsLeft: tier.ticketsLeft }
  return undefined
}
