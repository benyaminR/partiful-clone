import { describe, expect, it } from 'vitest'
import { CALENDAR_FILTERS, calendarDayQuerySchema, calendarQuerySchema } from './calendar.ts'

describe('Calendar filters', () => {
  it('are Going, Hosting, Interested and Invites', () => {
    expect(CALENDAR_FILTERS).toEqual(['Going', 'Hosting', 'Interested', 'Invites'])
  })
})

describe('calendarQuerySchema', () => {
  it('needs a range that ends after it starts', () => {
    expect(calendarQuerySchema.safeParse({ from: '2026-12-01T00:00:00Z', to: '2027-01-01T00:00:00Z' }).success).toBe(true)
    expect(calendarQuerySchema.safeParse({ from: '2027-01-01T00:00:00Z', to: '2026-12-01T00:00:00Z' }).success).toBe(false)
  })
})

describe('calendarDayQuerySchema', () => {
  it('needs a YYYY-MM-DD date and a City', () => {
    const cityId = '6f1c1a8e-3c1d-4f43-9d0e-0c8a2f1b7a11'
    expect(calendarDayQuerySchema.safeParse({ date: '2026-12-31', cityId }).success).toBe(true)
    expect(calendarDayQuerySchema.safeParse({ date: 'tomorrow', cityId }).success).toBe(false)
    expect(calendarDayQuerySchema.safeParse({ date: '2026-12-31' }).success).toBe(false)
  })
})
