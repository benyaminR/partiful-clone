import { eventInviteShare, eventLink, eventPreviewPageUrl } from './event-invite'

describe('eventLink', () => {
  it('is the custom-scheme deep link to the Event', () => {
    expect(eventLink('6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10')).toBe('partiful-clone://e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10')
  })
})

describe('eventPreviewPageUrl', () => {
  it('is the API\'s Event Preview Page for the Event', () => {
    expect(eventPreviewPageUrl('http://localhost:4000', '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'))
      .toBe('http://localhost:4000/e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10')
  })

  it('does not double the slash after an API URL that ends in one', () => {
    expect(eventPreviewPageUrl('http://192.168.1.20:4000/', '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'))
      .toBe('http://192.168.1.20:4000/e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10')
  })
})

describe('eventInviteShare', () => {
  it('carries the Event\'s title and its Event Preview Page in the message, so the link unfurls into a preview card', () => {
    expect(eventInviteShare('http://localhost:4000', { id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', title: 'Ada\'s birthday' })).toEqual({
      title: 'Ada\'s birthday',
      message: 'You\'re invited to Ada\'s birthday! RSVP here: http://localhost:4000/e/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
    })
  })
})
