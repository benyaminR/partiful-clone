import { z } from 'zod'
import { eventSchema } from './events.ts'

/** A Guest's relationship to an Event. */
export const GUEST_STATUSES = ['Invited', 'Going', 'Maybe', 'Can\'t Go', 'Pending', 'Declined', 'Waitlisted'] as const

export const guestStatusSchema = z.enum(GUEST_STATUSES)

export type GuestStatus = z.infer<typeof guestStatusSchema>

/** The Guest Statuses a Guest chooses by RSVPing. */
export const RSVP_GUEST_STATUSES = ['Going', 'Maybe', 'Can\'t Go'] as const satisfies readonly GuestStatus[]

/** `POST /events/:id/rsvp`: the signed-in User's RSVP. */
export const rsvpRequestSchema = z.object({
  guestStatus: z.enum(RSVP_GUEST_STATUSES, { error: 'Choose Going, Maybe or Can\'t Go' }),
  /** How many Plus Ones the Guest brings, up to the Event's Plus One limit. */
  plusOnes: z.number().int({ error: 'Plus Ones must be 0 or more' }).min(0, { error: 'Plus Ones must be 0 or more' }).default(0),
})

export type RsvpRequest = z.input<typeof rsvpRequestSchema>

/** A Guest as the guest list preview shows them. */
export const guestSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
})

export type Guest = z.infer<typeof guestSchema>

/** How many Guests an Event has in each Guest Status, and the first Going and Maybe Guests for the avatar stack. */
export const guestListPreviewSchema = z.object({
  counts: z.record(guestStatusSchema, z.number().int().nonnegative()),
  guests: z.array(guestSchema),
})

export type GuestListPreview = z.infer<typeof guestListPreviewSchema>

/** An Event as its Event page shows it to the signed-in User. */
export const eventPageSchema = eventSchema.extend({
  link: z.string(),
  /** Only Published, non-Past Events accept RSVPs. */
  acceptsRsvps: z.boolean(),
  viewerGuestStatus: guestStatusSchema.nullable(),
  /** The Plus Ones the viewer brings; 0 when they are not a Guest. */
  viewerPlusOnes: z.number().int().nonnegative(),
  /** Going spots still free, Plus Ones counted; `null` when Capacity is Unlimited. */
  spotsLeft: z.number().int().nonnegative().nullable(),
  guestListPreview: guestListPreviewSchema,
})

export type EventPage = z.infer<typeof eventPageSchema>
