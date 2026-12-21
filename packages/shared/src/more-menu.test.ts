import { describe, expect, it } from 'vitest'
import { calendarFilePath, muteRequestSchema } from './more-menu.ts'

describe('muteRequestSchema', () => {
  it('mutes or unmutes the Event for the viewer', () => {
    expect(muteRequestSchema.parse({ isMuted: true })).toEqual({ isMuted: true })
    expect(muteRequestSchema.parse({ isMuted: false })).toEqual({ isMuted: false })
  })

  it('rejects a request without a yes or no', () => {
    expect(muteRequestSchema.safeParse({ isMuted: 'yes' }).success).toBe(false)
    expect(muteRequestSchema.safeParse({}).success).toBe(false)
  })
})

describe('calendarFilePath', () => {
  it('is the API path of the Event\'s Calendar File', () => {
    expect(calendarFilePath('8f14e45f-ceea-467f-a0e6-6f9b3c1a2d4e')).toBe('/e/8f14e45f-ceea-467f-a0e6-6f9b3c1a2d4e/calendar.ics')
  })
})
