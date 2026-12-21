import type { CalendarEntry, CalendarFilter, Event } from '@partiful-clone/shared'

/** A month of the Calendar's grid; `month` is 1 to 12. */
export interface CalendarMonth { year: number, month: number }

export interface GridDay { date: string, isInMonth: boolean }

const DAY_MS = 24 * 60 * 60 * 1000

const pad = (value: number) => String(value).padStart(2, '0')
const dateOf = (instant: Date) => instant.toISOString().slice(0, 10)

/** The month's weeks, Sunday first, padded with the days of the months around it to whole weeks. Dates are `YYYY-MM-DD`. */
export function monthGrid({ year, month }: CalendarMonth): GridDay[][] {
  const first = Date.UTC(year, month - 1, 1)
  const gridStart = first - new Date(first).getUTCDay() * DAY_MS
  const lastOfMonth = Date.UTC(year, month, 0)
  const weekCount = Math.ceil((new Date(first).getUTCDay() + new Date(lastOfMonth).getUTCDate()) / 7)
  return Array.from({ length: weekCount }, (_, week) => Array.from({ length: 7 }, (_, weekday) => {
    const date = dateOf(new Date(gridStart + (week * 7 + weekday) * DAY_MS))
    return { date, isInMonth: date.startsWith(`${year}-${pad(month)}-`) }
  }))
}

/**
 * The UTC instants to ask the API for: the grid's first day, a day early so Events of zones ahead of UTC are not missed, until
 * a day after its last.
 */
export function monthRange(calendarMonth: CalendarMonth): { from: string, to: string } {
  const grid = monthGrid(calendarMonth)
  const firstDay = Date.parse(`${grid[0]![0]!.date}T00:00:00Z`)
  const lastDay = Date.parse(`${grid.at(-1)![6]!.date}T00:00:00Z`)
  return { from: new Date(firstDay - DAY_MS).toISOString(), to: new Date(lastDay + 2 * DAY_MS).toISOString() }
}

export const monthOf = (date: string): CalendarMonth => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) })

/** The month `by` months after (or, if negative, before) the given one. */
export function shiftMonth({ year, month }: CalendarMonth, by: number): CalendarMonth {
  const index = year * 12 + (month - 1) + by
  return { year: Math.floor(index / 12), month: (index % 12) + 1 }
}

/** The `YYYY-MM-DD` day an Event starts on, read in its own timezone. */
export const dayOfEvent = ({ startsAt, timezone }: Pick<Event, 'startsAt' | 'timezone'>): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(startsAt))

/** The entries matching any filter that is on, or all of them while none is. */
export const filterEntries = (entries: CalendarEntry[], active: CalendarFilter[]): CalendarEntry[] =>
  active.length === 0 ? entries : entries.filter(({ filters }) => filters.some((filter) => active.includes(filter)))

/** The entries grouped by the day they start on, days in order. */
export function groupByDay(entries: CalendarEntry[]): { date: string, entries: CalendarEntry[] }[] {
  const days = new Map<string, CalendarEntry[]>()
  for (const entry of [...entries].sort((a, b) => a.event.startsAt.localeCompare(b.event.startsAt))) {
    const date = dayOfEvent(entry.event)
    days.set(date, [...(days.get(date) ?? []), entry])
  }
  return [...days].map(([date, dayEntries]) => ({ date, entries: dayEntries }))
}
