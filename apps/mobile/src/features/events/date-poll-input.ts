import { datePollRequestSchema, formatEventTime, type CreateEventRequest, type DatePoll, type DatePollRequest, type EventTime } from '@partiful-clone/shared'
import type { InputReading } from '@/features/auth/auth-input'
import { readEventEditorInput, readEventEditorTime, toWallClock, type EventEditorInput } from './event-editor-input'

/** What a Date Poll Option's fields hold, in the Event's timezone: a `YYYY-MM-DD` date, an `HH:MM` start and an optional `HH:MM` end that day. */
export interface DatePollOptionInput {
  date: string
  startTime: string
  /** Blank means the Date Poll Option has no end. */
  endTime: string
}

export const blankDatePollOption = (): DatePollOptionInput => ({ date: '', startTime: '', endTime: '' })

/** The Date Poll Options' fields checked against the API's contract: the request to send, or the first problem to show. */
export function readDatePollInput(options: DatePollOptionInput[], timezone: string): InputReading<DatePollRequest> {
  const read: DatePollRequest['options'] = []
  for (const { date, startTime, endTime } of options) {
    const time = readEventEditorTime({ startDate: date, startTime, endDate: '', endTime, timezone })
    if (!time.isValid) return time
    read.push(time.request.endsAt === null ? { startsAt: time.request.startsAt } : { startsAt: time.request.startsAt, endsAt: time.request.endsAt })
  }
  const parsed = datePollRequestSchema.safeParse({ options: read })
  if (!parsed.success) return { isValid: false, message: parsed.error.issues[0]?.message ?? 'Check your dates' }
  return { isValid: true, request: { options: read } }
}

/**
 * The editor's fields when the Host polls the Guests instead of setting a date: the Event to save, which takes its soonest
 * Date Poll Option's date until the Host picks one, and its Date Poll; or the first problem to show.
 */
export function readPolledEventEditorInput(
  input: EventEditorInput, options: DatePollOptionInput[],
): InputReading<{ event: CreateEventRequest, datePoll: DatePollRequest }> {
  const datePoll = readDatePollInput(options, input.timezone)
  if (!datePoll.isValid) return datePoll
  const soonestStart = datePoll.request.options.map(({ startsAt }) => startsAt).sort()[0]
  const soonest = options[datePoll.request.options.findIndex(({ startsAt }) => startsAt === soonestStart)]!
  const event = readEventEditorInput({ ...input, startDate: soonest.date, startTime: soonest.startTime, endDate: '', endTime: soonest.endTime })
  if (!event.isValid) return event
  return { isValid: true, request: { event: event.request, datePoll: datePoll.request } }
}

/** The fields filled with the Date Poll's Date Poll Options, so its Host can edit them. */
export const toDatePollOptionInputs = (datePoll: DatePoll, timezone: string): DatePollOptionInput[] =>
  datePoll.options.map(({ startsAt, endsAt }) => {
    const start = toWallClock(startsAt, timezone)
    return { date: start.date, startTime: start.time, endTime: endsAt === null ? '' : toWallClock(endsAt, timezone).time }
  })

/** Whether `request` holds just the Date Poll's Date Poll Options: saving it again would only wipe the votes. */
export function isSameDatePoll(datePoll: DatePoll | null, request: DatePollRequest): boolean {
  if (datePoll === null) return false
  const key = ({ startsAt, endsAt }: { startsAt: string, endsAt?: string | null }) => `${new Date(startsAt).toISOString()}–${endsAt == null ? '' : new Date(endsAt).toISOString()}`
  const saved = datePoll.options.map(key).sort()
  const sent = request.options.map(key).sort()
  return saved.length === sent.length && saved.every((option, index) => option === sent[index])
}

/** The ids of the Date Poll Options the viewer voted for. */
export const viewerDatePollVotes = (datePoll: DatePoll): string[] =>
  datePoll.options.filter(({ viewerHasVoted }) => viewerHasVoted).map(({ id }) => id)

/** The viewer's votes with a vote on `optionId` added, or taken back if they had one. */
export const toggleDatePollVote = (optionIds: string[], optionId: string): string[] =>
  optionIds.includes(optionId) ? optionIds.filter((id) => id !== optionId) : [...optionIds, optionId]

/** The Event's date and time as its page and Home cards show them: "Date TBD" while its Date Poll has no winner. */
export const eventTimeLabel = (event: EventTime & { isDateTbd: boolean }): string =>
  event.isDateTbd ? 'Date TBD' : formatEventTime(event)

/** How many voted for a Date Poll Option, e.g. `3 votes`. */
export const formatVoteCount = (voteCount: number): string =>
  voteCount === 0 ? 'No votes yet' : `${voteCount} ${voteCount === 1 ? 'vote' : 'votes'}`
