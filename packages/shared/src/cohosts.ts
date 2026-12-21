import { z } from 'zod'
import { LINK_SCHEME, eventHostSchema } from './events.ts'
import { guestSchema } from './rsvps.ts'

/** `GET /events/:id/hosts`: what Manage Hosts shows a Host or Cohost. */
export const manageHostsSchema = z.object({
  host: eventHostSchema,
  /** Earliest added first. */
  cohosts: z.array(eventHostSchema),
  /** The Event's Guests who are neither its Host nor a Cohost, whom a Host or Cohost can add as Cohosts. Earliest Guest first. */
  guests: z.array(guestSchema),
  /** The Cohost Link; `null` while Add Cohost Via Link is off. */
  cohostLink: z.string().nullable(),
})

export type ManageHosts = z.infer<typeof manageHostsSchema>

/** `POST /events/:id/cohosts`: the Guest a Host or Cohost makes a Cohost. */
export const addCohostRequestSchema = z.object({
  userId: z.uuid({ error: 'Choose a Guest' }),
})

export type AddCohostRequest = z.infer<typeof addCohostRequestSchema>

/** `PUT /events/:id/cohost-link`: turn Add Cohost Via Link on (a new Cohost Link) or off. */
export const cohostLinkRequestSchema = z.object({
  isEnabled: z.boolean(),
})

export type CohostLinkRequest = z.infer<typeof cohostLinkRequestSchema>

/** The Cohost Link with `token`, e.g. `partiful-clone://cohost/{token}` (ADR-0005). */
export const cohostLink = (token: string): string => `${LINK_SCHEME}://cohost/${token}`
