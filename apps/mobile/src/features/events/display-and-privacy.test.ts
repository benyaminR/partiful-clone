import { guestListNotice, hiddenAddressHint } from './display-and-privacy'

describe('guestListNotice', () => {
  it('says nothing when every Guest is shown', () => {
    expect(guestListNotice({ viewerRole: null, guestListDisplay: 'All Guests' })).toBeNull()
  })

  it('tells a Guest that only Going Guests are shown', () => {
    expect(guestListNotice({ viewerRole: null, guestListDisplay: 'Going only' })).toBe('Only Going Guests are shown')
  })

  it('tells a Guest that only the Hosts can see the Guest List', () => {
    expect(guestListNotice({ viewerRole: null, guestListDisplay: 'Hosts only' })).toBe('Only the Hosts can see the Guest List')
  })

  it('tells a Host who else sees the Guest List', () => {
    expect(guestListNotice({ viewerRole: 'Host', guestListDisplay: 'Going only' })).toBe('Guests see only the Going Guests')
    expect(guestListNotice({ viewerRole: 'Cohost', guestListDisplay: 'Hosts only' })).toBe('Only you and your Cohosts see the Guest List')
    expect(guestListNotice({ viewerRole: 'Host', guestListDisplay: 'All Guests' })).toBeNull()
  })
})

describe('hiddenAddressHint', () => {
  const hidden = { viewerRole: null, viewerGuestStatus: 'Maybe', isAddressHiddenUntilGoing: true } as const

  it('tells a viewer who is not Going that the address shows once they are', () => {
    expect(hiddenAddressHint(hidden)).toBe('The exact address shows once you\'re Going')
    expect(hiddenAddressHint({ ...hidden, viewerGuestStatus: null })).toBe('The exact address shows once you\'re Going')
  })

  it('says nothing to a Going Guest, nor when the address is not hidden', () => {
    expect(hiddenAddressHint({ ...hidden, viewerGuestStatus: 'Going' })).toBeNull()
    expect(hiddenAddressHint({ ...hidden, isAddressHiddenUntilGoing: false })).toBeNull()
  })

  it('tells the Host that Guests see only the city until they are Going', () => {
    expect(hiddenAddressHint({ ...hidden, viewerRole: 'Host', viewerGuestStatus: null })).toBe('Guests see only the city until they\'re Going')
  })
})
