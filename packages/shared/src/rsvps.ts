import { z } from 'zod'
import { customFieldResponseSchema, eventSectionSchema } from './custom-fields.ts'
import { eventSchema, instantSchema } from './events.ts'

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

/** How an Event's RSVP bar draws its buttons. Visual only. */
export const RSVP_BUTTON_STYLES = ['Classic', 'Hearts', 'Emojis'] as const

export const rsvpButtonStyleSchema = z.enum(RSVP_BUTTON_STYLES, { error: 'Pick one of the RSVP Button Styles' })

export type RsvpButtonStyle = z.infer<typeof rsvpButtonStyleSchema>

/** A new Event's RSVP Button Style. */
export const DEFAULT_RSVP_BUTTON_STYLE: RsvpButtonStyle = 'Classic'

/** An Event's RSVP Options: whether Guests are offered Maybe, the RSVP Button Style and the RSVP Deadline, if any. */
export const rsvpOptionsSchema = z.object({
  isMaybeEnabled: z.boolean(),
  rsvpButtonStyle: rsvpButtonStyleSchema,
  /** RSVPs close once it passes; `null` when the Event accepts RSVPs until it is Past. */
  rsvpDeadline: z.iso.datetime().nullable(),
})

export type RsvpOptions = z.infer<typeof rsvpOptionsSchema>

/** `PUT /events/:id/rsvp-options`: a Host's or Cohost's RSVP Options for the Event. */
export const rsvpOptionsRequestSchema = z.object({
  isMaybeEnabled: z.boolean(),
  rsvpButtonStyle: rsvpButtonStyleSchema,
  rsvpDeadline: instantSchema.nullable(),
})

export type RsvpOptionsRequest = z.input<typeof rsvpOptionsRequestSchema>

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
  /** Only Published, non-Past Events whose RSVP Deadline has not passed accept RSVPs. */
  acceptsRsvps: z.boolean(),
  rsvpOptions: rsvpOptionsSchema,
  viewerGuestStatus: guestStatusSchema.nullable(),
  guestListPreview: guestListPreviewSchema,
  /** In the order the Host put them. */
  customFields: z.array(customFieldResponseSchema),
  /** In the order the Host put them. */
  sections: z.array(eventSectionSchema),
})

export type EventPage = z.infer<typeof eventPageSchema>
