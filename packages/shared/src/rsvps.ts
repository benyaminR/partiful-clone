import { z } from 'zod'
import { customFieldResponseSchema, eventSectionSchema } from './custom-fields.ts'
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
})

export type RsvpRequest = z.infer<typeof rsvpRequestSchema>

/** The Guest Statuses an RSVP asks a Host to approve when the Event requires Guest Approval. */
export const APPROVAL_GUEST_STATUSES = ['Going', 'Maybe'] as const satisfies readonly GuestStatus[]

/** A Pending Guest as the Approval Queue shows them: who, the Guest Status their RSVP chose, and since when they are Pending. */
export const pendingGuestSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  rsvpGuestStatus: z.enum(APPROVAL_GUEST_STATUSES),
  pendingSince: z.iso.datetime(),
})

export type PendingGuest = z.infer<typeof pendingGuestSchema>

/** `GET /events/:id/approval-queue`: the Event's Pending Guests, longest Pending first. Hosts and Cohosts only. */
export const approvalQueueSchema = z.object({
  guests: z.array(pendingGuestSchema),
})

export type ApprovalQueue = z.infer<typeof approvalQueueSchema>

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
  guestListPreview: guestListPreviewSchema,
  /** In the order the Host put them. */
  customFields: z.array(customFieldResponseSchema),
  /** In the order the Host put them. */
  sections: z.array(eventSectionSchema),
})

export type EventPage = z.infer<typeof eventPageSchema>
