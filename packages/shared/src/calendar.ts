import { z } from 'zod'
import { eventSchema, instantSchema } from './events.ts'
import { searchEventResultSchema } from './search.ts'

/** The filters of the Calendar tab, each keeping the Events the viewer relates to that way. */
export const CALENDAR_FILTERS = ['Going', 'Hosting', 'Interested', 'Invites'] as const

export const calendarFilterSchema = z.enum(CALENDAR_FILTERS)

export type CalendarFilter = z.infer<typeof calendarFilterSchema>

/** `GET /calendar?from=&to=`: the viewer's Events starting from `from` (included) until `to` (excluded). */
export const calendarQuerySchema = z.object({ from: instantSchema, to: instantSchema })
  .refine(({ from, to }) => to > from, { error: 'The end must be after the start', path: ['to'] })

export type CalendarQuery = z.infer<typeof calendarQuerySchema>

/** An Event on the viewer's Calendar with every filter it matches: Going, Hosting (Host or Cohost), Interested or Invites. */
export const calendarEntrySchema = z.object({
  event: eventSchema,
  filters: z.array(calendarFilterSchema).min(1),
})

export type CalendarEntry = z.infer<typeof calendarEntrySchema>

export const calendarSchema = z.object({ entries: z.array(calendarEntrySchema) })

export type Calendar = z.infer<typeof calendarSchema>

/** `GET /calendar/day?date=&cityId=`: `date` is a `YYYY-MM-DD` read in each Event's own timezone. */
export const calendarDayQuerySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: 'Pick a day' }),
  cityId: z.uuid(),
})

export type CalendarDayQuery = z.infer<typeof calendarDayQuerySchema>

/** Events on this day: the City's Public Events on the day, soonest first. */
export const eventsOnDaySchema = z.object({ events: z.array(searchEventResultSchema) })

export type EventsOnDay = z.infer<typeof eventsOnDaySchema>
