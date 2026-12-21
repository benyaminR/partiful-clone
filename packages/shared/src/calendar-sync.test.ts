import { describe, expect, it } from 'vitest'
import { calendarSyncFeedPath, calendarSyncSchema } from './calendar-sync.ts'

describe('calendarSyncFeedPath', () => {
  it('is the API path of the User\'s Calendar Sync Feed, named by its secret token', () => {
    expect(calendarSyncFeedPath('k3y-T0ken_x')).toBe('/calendar-sync/k3y-T0ken_x/calendar.ics')
  })
})

describe('calendarSyncSchema', () => {
  it('gives the path of the signed-in User\'s Calendar Sync Feed', () => {
    const calendarSync = { feedPath: '/calendar-sync/k3y-T0ken_x/calendar.ics' }

    expect(calendarSyncSchema.parse(calendarSync)).toEqual(calendarSync)
  })

  it('rejects an answer without a feed path', () => {
    expect(calendarSyncSchema.safeParse({}).success).toBe(false)
    expect(calendarSyncSchema.safeParse({ feedPath: '' }).success).toBe(false)
  })
})
