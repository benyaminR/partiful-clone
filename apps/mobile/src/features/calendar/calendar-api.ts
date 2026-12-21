import { apiErrorSchema, calendarSchema, eventsOnDaySchema, type CalendarEntry, type SearchEventResult } from '@partiful-clone/shared'

export type CalendarResult = { isOk: true, entries: CalendarEntry[] } | { isOk: false, message: string }
export type EventsOnDayResult = { isOk: true, events: SearchEventResult[] } | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

/** The viewer's Events starting from `from` until `to` (UTC instants), each with its filters. `fetcher` must prove the signed-in User. */
export async function fetchCalendar(apiUrl: string, from: string, to: string, fetcher: typeof fetch): Promise<CalendarResult> {
  const answer = await request(fetcher, `${apiUrl}/calendar?${new URLSearchParams({ from, to })}`)
  if (!answer.isOk) return answer
  const parsed = calendarSchema.safeParse(answer.json)
  return parsed.success ? { isOk: true, entries: parsed.data.entries } : { isOk: false, message: UNEXPECTED }
}

/** Events on this day: the Public Events of a City on a `YYYY-MM-DD` day, each with whether the viewer starred it Interested. */
export async function fetchEventsOnDay(apiUrl: string, date: string, cityId: string, fetcher: typeof fetch): Promise<EventsOnDayResult> {
  const answer = await request(fetcher, `${apiUrl}/calendar/day?${new URLSearchParams({ date, cityId })}`)
  if (!answer.isOk) return answer
  const parsed = eventsOnDaySchema.safeParse(answer.json)
  return parsed.success ? { isOk: true, events: parsed.data.events } : { isOk: false, message: UNEXPECTED }
}

async function request(fetcher: typeof fetch, url: string): Promise<{ isOk: true, json: unknown } | { isOk: false, message: string }> {
  let answer: Response
  try {
    answer = await fetcher(url, { method: 'GET' })
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (answer.ok) return { isOk: true, json }
  const error = apiErrorSchema.safeParse(json)
  return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
}
