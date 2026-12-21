import { eventSettingsSections } from './event-settings-sections'

describe('eventSettingsSections', () => {
  it('lists Manage Hosts, RSVP Options, Chip In, Questionnaire, Audience/Privacy, Display & Privacy, Community, Photo Album, Auto-Reminders, Tickets and Help/Support, the sections built so far, to a Host', () => {
    expect(eventSettingsSections({ viewerRole: 'Host' })).toEqual(['Manage Hosts', 'RSVP Options', 'Chip In', 'Questionnaire', 'Audience/Privacy', 'Display & Privacy', 'Community', 'Photo Album', 'Auto-Reminders', 'Tickets', 'Help/Support'])
  })

  it('lists the same sections to a Cohost', () => {
    expect(eventSettingsSections({ viewerRole: 'Cohost' })).toEqual(['Manage Hosts', 'RSVP Options', 'Chip In', 'Questionnaire', 'Audience/Privacy', 'Display & Privacy', 'Community', 'Photo Album', 'Auto-Reminders', 'Tickets', 'Help/Support'])
  })

  it('lists nothing to Guests and every other viewer', () => {
    expect(eventSettingsSections({ viewerRole: null })).toEqual([])
  })
})
