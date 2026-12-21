import { MAX_TICKETS_PER_CHECKOUT, type EventPage, type TicketTier } from '@partiful-clone/shared'

/** Whether the Event is ticketed: any Ticket Tier makes its RSVP bar show "Get tickets". */
export const isTicketed = ({ ticketTiers }: Pick<EventPage, 'ticketTiers'>): boolean => ticketTiers.length > 0

/** The most Tickets of the Ticket Tier one checkout can buy: what it has left, up to 10. */
export const maxTicketsToBuy = ({ ticketsLeft }: Pick<TicketTier, 'ticketsLeft'>): number => Math.min(ticketsLeft, MAX_TICKETS_PER_CHECKOUT)

/** The Get tickets modal's quantity after a step of `step`, kept between 1 and the most Tickets of `tier` one checkout can buy. */
export const stepTicketQuantity = (quantity: number, step: number, tier: Pick<TicketTier, 'ticketsLeft'>): number =>
  Math.max(1, Math.min(maxTicketsToBuy(tier), quantity + step))

/** The ticketed Event's RSVP bar button: "Get tickets", or the Tickets the viewer holds. */
export function getTicketsLabel({ viewerTicketCount }: Pick<EventPage, 'viewerTicketCount'>): string {
  if (viewerTicketCount === 0) return 'Get tickets'
  return `You have ${viewerTicketCount} ${viewerTicketCount === 1 ? 'Ticket' : 'Tickets'} · Get more`
}
