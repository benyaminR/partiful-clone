import { eventSettingsSections } from './event-settings-sections'

describe('eventSettingsSections', () => {
  it('lists RSVP Options, Audience/Privacy, Display & Privacy and Help/Support, the sections built so far, to a Host', () => {
    expect(eventSettingsSections({ viewerRole: 'Host' })).toEqual(['RSVP Options', 'Audience/Privacy', 'Display & Privacy', 'Help/Support'])
  })

  it('lists the same sections to a Cohost', () => {
    expect(eventSettingsSections({ viewerRole: 'Cohost' })).toEqual(['RSVP Options', 'Audience/Privacy', 'Display & Privacy', 'Help/Support'])
  })

  it('lists nothing to Guests and every other viewer', () => {
    expect(eventSettingsSections({ viewerRole: null })).toEqual([])
  })
})
