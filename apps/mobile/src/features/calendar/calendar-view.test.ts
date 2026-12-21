import type { CalendarEntry } from '@partiful-clone/shared'
import { dayOfEvent, filterEntries, groupByDay, monthGrid, monthRange, shiftMonth } from './calendar-view'

const entry = (startsAt: string, filters: CalendarEntry['filters'], timezone = 'UTC'): CalendarEntry =>
  ({ event: { id: startsAt + filters.join(), startsAt, timezone } as CalendarEntry['event'], filters })

describe('monthGrid', () => {
  it('lists whole weeks from Sunday, the month\'s days marked', () => {
    const grid = monthGrid({ year: 2026, month: 12 })

    expect(grid).toHaveLength(5)
    expect(grid[0]![0]).toEqual({ date: '2026-11-29', isInMonth: false })
    expect(grid[0]![2]).toEqual({ date: '2026-12-01', isInMonth: true })
    expect(grid[4]![6]).toEqual({ date: '2027-01-02', isInMonth: false })
  })

  it('has six weeks when the month needs them', () => {
    expect(monthGrid({ year: 2026, month: 8 })).toHaveLength(6)
  })
})

describe('monthRange', () => {
  it('spans the grid, from its first day to after its last', () => {
    expect(monthRange({ year: 2026, month: 12 })).toEqual({ from: '2026-11-28T00:00:00.000Z', to: '2027-01-04T00:00:00.000Z' })
  })
})

describe('shiftMonth', () => {
  it('moves across years', () => {
    expect(shiftMonth({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 })
    expect(shiftMonth({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 })
  })
})

describe('dayOfEvent', () => {
  it('reads the date in the Event\'s own timezone', () => {
    expect(dayOfEvent({ startsAt: '2026-12-31T23:30:00.000Z', timezone: 'Europe/Berlin' })).toBe('2027-01-01')
    expect(dayOfEvent({ startsAt: '2026-12-31T23:30:00.000Z', timezone: 'UTC' })).toBe('2026-12-31')
  })
})

describe('filterEntries', () => {
  const entries = [entry('2026-12-01T10:00:00.000Z', ['Going']), entry('2026-12-02T10:00:00.000Z', ['Hosting', 'Going']), entry('2026-12-03T10:00:00.000Z', ['Invites'])]

  it('keeps every Event while no filter is on', () => {
    expect(filterEntries(entries, [])).toEqual(entries)
  })

  it('keeps the Events matching any filter that is on', () => {
    expect(filterEntries(entries, ['Hosting', 'Invites'])).toEqual([entries[1], entries[2]])
  })
})

describe('groupByDay', () => {
  it('groups the entries by the day they fall on, in order', () => {
    const first = entry('2026-12-02T10:00:00.000Z', ['Going'])
    const second = entry('2026-12-02T18:00:00.000Z', ['Hosting'])
    const third = entry('2026-12-05T18:00:00.000Z', ['Going'])

    expect(groupByDay([first, second, third])).toEqual([
      { date: '2026-12-02', entries: [first, second] },
      { date: '2026-12-05', entries: [third] },
    ])
  })
})
