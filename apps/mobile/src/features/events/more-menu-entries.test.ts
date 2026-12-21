import { moreMenuEntries } from './more-menu-entries'

describe('moreMenuEntries', () => {
  it('gives the Host of a Published Event Event Settings, View questionnaire responses, Cancel Event and Delete Event', () => {
    expect(moreMenuEntries({ viewerRole: 'Host', status: 'Published' }))
      .toEqual(['Event Settings', 'View questionnaire responses', 'Cancel Event', 'Delete Event'])
  })

  it.each(['Draft', 'Cancelled'] as const)('offers no Cancel Event on a %s Event', (status) => {
    expect(moreMenuEntries({ viewerRole: 'Host', status })).toEqual(['Event Settings', 'View questionnaire responses', 'Delete Event'])
  })

  it('never offers a Cohost Delete Event', () => {
    expect(moreMenuEntries({ viewerRole: 'Cohost', status: 'Published' })).toEqual(['Event Settings', 'View questionnaire responses', 'Cancel Event'])
  })

  it('gives a viewer with no host role nothing', () => {
    expect(moreMenuEntries({ viewerRole: null, status: 'Published' })).toEqual([])
  })
})
