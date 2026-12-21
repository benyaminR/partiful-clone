import { eventSettingsSections } from './event-settings-sections'

describe('eventSettingsSections', () => {
  it('lists Help/Support, the only section built so far, to a Host', () => {
    expect(eventSettingsSections({ viewerRole: 'Host' })).toEqual(['Help/Support'])
  })

  it('lists the same sections to a Cohost', () => {
    expect(eventSettingsSections({ viewerRole: 'Cohost' })).toEqual(['Help/Support'])
  })

  it('lists nothing to Guests and every other viewer', () => {
    expect(eventSettingsSections({ viewerRole: null })).toEqual([])
  })
})
