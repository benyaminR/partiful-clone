import { z } from 'zod'
import { instantSchema } from './events.ts'

/** The fewest and most Date Poll Options a Date Poll has. */
export const MIN_DATE_POLL_OPTIONS = 2
export const MAX_DATE_POLL_OPTIONS = 10

/** A Date Poll Option as the Host adds it: a start and an optional end. */
export const datePollOptionRequestSchema = z.object({
  startsAt: instantSchema,
  endsAt: instantSchema.optional(),
}).refine((option) => option.endsAt === undefined || option.endsAt > option.startsAt, {
  error: 'The end must be after the start',
  path: ['endsAt'],
})

export type DatePollOptionRequest = z.input<typeof datePollOptionRequestSchema>

/** `PUT /events/:id/date-poll`: a Host's or Cohost's Date Poll Options, replacing the Date Poll's earlier ones and their votes. */
export const datePollRequestSchema = z.object({
  options: z.array(datePollOptionRequestSchema)
    .min(MIN_DATE_POLL_OPTIONS, { error: `Add at least ${MIN_DATE_POLL_OPTIONS} dates to poll your guests` })
    .max(MAX_DATE_POLL_OPTIONS, { error: `A Date Poll has at most ${MAX_DATE_POLL_OPTIONS} dates` })
    .refine((options) => new Set(options.map(({ startsAt }) => startsAt)).size === options.length, { error: 'Each date can be polled only once' }),
})

export type DatePollRequest = z.input<typeof datePollRequestSchema>

/** `PUT /events/:id/date-poll/votes`: every Date Poll Option that works for the viewer, replacing their earlier votes; none clears them. */
export const datePollVotesRequestSchema = z.object({
  optionIds: z.array(z.uuid()),
})

export type DatePollVotesRequest = z.input<typeof datePollVotesRequestSchema>

/** `POST /events/:id/date-poll/winner`: the Date Poll Option a Host or Cohost picks, which sets the Event's date. */
export const datePollWinnerRequestSchema = z.object({
  optionId: z.uuid(),
})

export type DatePollWinnerRequest = z.input<typeof datePollWinnerRequestSchema>

/** A Date Poll Option as the Event page shows it: how many voted for it and whether the viewer did. */
export const datePollOptionSchema = z.object({
  id: z.uuid(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime().nullable(),
  voteCount: z.number().int().nonnegative(),
  viewerHasVoted: z.boolean(),
})

export type DatePollOption = z.infer<typeof datePollOptionSchema>

/** An Event's Date Poll: its Date Poll Options, soonest first, and the one the Host picked, `null` while the Event's date is TBD. */
export const datePollSchema = z.object({
  options: z.array(datePollOptionSchema),
  winningOptionId: z.uuid().nullable(),
})

export type DatePoll = z.infer<typeof datePollSchema>
