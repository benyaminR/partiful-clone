import { eventInviteShare, eventLink } from './event-invite'

describe('eventLink', () => {
  it('is the custom-scheme deep link to the Event', () => {
    expect(eventLink('6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10')).toBe('partiful-clone://e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10')
  })
})

describe('eventInviteShare', () => {
  it('invites to the Event by title with its link', () => {
    expect(eventInviteShare({ id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', title: 'Ada\'s birthday' })).toEqual({
      title: 'Ada\'s birthday',
      message: 'You\'re invited to Ada\'s birthday! RSVP here: partiful-clone://e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
      url: 'partiful-clone://e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
    })
  })
})
