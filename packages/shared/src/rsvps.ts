import { z } from 'zod'
import { chipInSchema } from './chip-in.ts'
import { linkedCommunitySchema } from './communities.ts'
import { customFieldResponseSchema, eventSectionSchema } from './custom-fields.ts'
import { datePollSchema } from './date-poll.ts'
import { eventSchema, instantSchema } from './events.ts'
import { answerSchema, questionnaireSchema } from './questionnaire.ts'
import { ticketTierSchema } from './tickets.ts'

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
  /** The Guest's answers to the Event's Questionnaire, which an RSVP of Going or Maybe needs while it is on. */
  answers: z.array(answerSchema).optional(),
})

export type RsvpRequest = z.input<typeof rsvpRequestSchema>

/** How an Event's RSVP bar draws its buttons. Visual only. */
export const RSVP_BUTTON_STYLES = ['Classic', 'Hearts', 'Emojis'] as const

export const rsvpButtonStyleSchema = z.enum(RSVP_BUTTON_STYLES, { error: 'Pick one of the RSVP Button Styles' })

export type RsvpButtonStyle = z.infer<typeof rsvpButtonStyleSchema>

/** A new Event's RSVP Button Style. */
export const DEFAULT_RSVP_BUTTON_STYLE: RsvpButtonStyle = 'Classic'

/**
 * An Event's RSVP Options: whether Guests are offered Maybe, the RSVP Button Style, the RSVP Deadline, if any,
 * and Allow Guests To Invite Mutuals.
 */
export const rsvpOptionsSchema = z.object({
  isMaybeEnabled: z.boolean(),
  rsvpButtonStyle: rsvpButtonStyleSchema,
  /** RSVPs close once it passes; `null` when the Event accepts RSVPs until it is Past. */
  rsvpDeadline: z.iso.datetime().nullable(),
  /** Allow Guests To Invite Mutuals: Going and Maybe Guests may invite their Mutuals too, not only Hosts and Cohosts. */
  allowsGuestsToInviteMutuals: z.boolean(),
})

export type RsvpOptions = z.infer<typeof rsvpOptionsSchema>

/** `PUT /events/:id/rsvp-options`: a Host's or Cohost's RSVP Options for the Event. */
export const rsvpOptionsRequestSchema = z.object({
  isMaybeEnabled: z.boolean(),
  rsvpButtonStyle: rsvpButtonStyleSchema,
  rsvpDeadline: instantSchema.nullable(),
  /** Off when left out. */
  allowsGuestsToInviteMutuals: z.boolean().default(false),
})

export type RsvpOptionsRequest = z.input<typeof rsvpOptionsRequestSchema>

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

/** A Guest as the Guest List Preview shows them. */
export const guestSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
})

export type Guest = z.infer<typeof guestSchema>

/** `GET /events/:id/guests`: the Event's Guests the viewer may see per its Guest List Display, by Guest Status, earliest RSVP first. */
export const guestListSchema = z.object({
  guests: z.array(guestSchema.extend({
    guestStatus: guestStatusSchema,
    plusOnes: z.number().int().nonnegative(),
  })),
})

export type GuestList = z.infer<typeof guestListSchema>

/** How many Guests an Event has in each Guest Status, and the first Going and Maybe Guests the viewer may see per the Guest List Display, for the avatar stack. */
export const guestListPreviewSchema = z.object({
  counts: z.record(guestStatusSchema, z.number().int().nonnegative()),
  guests: z.array(guestSchema),
})

export type GuestListPreview = z.infer<typeof guestListPreviewSchema>

/** How many hours before an Event starts the scheduler sends a Personal Reminder (Remind me). */
export const PERSONAL_REMINDER_HOURS_BEFORE = 1

/** An Event as its Event page shows it to the signed-in User. */
export const eventPageSchema = eventSchema.extend({
  link: z.string(),
  /** Only Published, non-Past Events whose RSVP Deadline has not passed accept RSVPs. */
  acceptsRsvps: z.boolean(),
  rsvpOptions: rsvpOptionsSchema,
  viewerGuestStatus: guestStatusSchema.nullable(),
  /** The Plus Ones the viewer brings; 0 when they are not a Guest. */
  viewerPlusOnes: z.number().int().nonnegative(),
  /** Going spots still free, Plus Ones counted; `null` when Capacity is Unlimited. */
  spotsLeft: z.number().int().nonnegative().nullable(),
  guestListPreview: guestListPreviewSchema,
  /** In the order the Host put them. */
  customFields: z.array(customFieldResponseSchema),
  /** In the order the Host put them. */
  sections: z.array(eventSectionSchema),
  /** `null` when the Event has no Chip In. */
  chipIn: chipInSchema.nullable(),
  /** The viewer's Paid Flag: whether they say they paid the Chip In. Never verified. */
  viewerHasPaid: z.boolean(),
  questionnaire: questionnaireSchema,
  /** The viewer's answers to the Questionnaire, in its order; none when they are not a Guest. */
  viewerAnswers: z.array(answerSchema),
  /** In the order the Host put them. Any Ticket Tier makes the Event ticketed: its RSVP bar shows "Get tickets". */
  ticketTiers: z.array(ticketTierSchema),
  /** The Tickets the viewer bought; 0 when they hold none. */
  viewerTicketCount: z.number().int().nonnegative(),
  /** Whether the viewer muted the Event: it sends them no Notifications while they have. */
  viewerHasMuted: z.boolean(),
  /** `null` when the Host set a fixed date instead of polling the Guests. */
  datePoll: datePollSchema.nullable(),
  /** Whether the viewer may invite their Mutuals: a Host or Cohost always, a Going or Maybe Guest while the Event allows Guests to invite Mutuals. */
  canViewerInviteMutuals: z.boolean(),
  /** The Community the Event is a Linked Event of; `null` when it is linked to none. */
  linkedCommunity: linkedCommunitySchema.nullable(),
  /** Whether the viewer starred the Event Interested. Never a Guest Status: it does not make them a Guest. */
  viewerIsInterested: z.boolean(),
  /** Whether the viewer set a Personal Reminder (Remind me) on the Event that is still to be sent. */
  viewerHasPersonalReminder: z.boolean(),
  /** Whether the viewer Follows the Event's Host, for the Follow button on its Host card. */
  viewerFollowsHost: z.boolean(),
})

export type EventPage = z.infer<typeof eventPageSchema>
