import { eventPathOfLink, pendingLinkActionOn, rememberPendingLink, takePendingLink } from './pending-link'

const id = '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

describe('eventPathOfLink', () => {
  it('finds the Event of a custom-scheme deep link', () => {
    expect(eventPathOfLink(`partiful-clone://e/${id}`)).toBe(`/e/${id}`)
  })

  it('finds the Event of an Expo Go link', () => {
    expect(eventPathOfLink(`exp://192.168.1.20:8081/--/e/${id}`)).toBe(`/e/${id}`)
  })

  it('finds the Event of an app path', () => {
    expect(eventPathOfLink(`/e/${id}?ref=share`)).toBe(`/e/${id}`)
  })

  it('finds nothing in a link that does not open an Event', () => {
    expect(eventPathOfLink('partiful-clone://')).toBeUndefined()
    expect(eventPathOfLink('partiful-clone://u/7')).toBeUndefined()
    expect(eventPathOfLink('/profile')).toBeUndefined()
  })
})

describe('rememberPendingLink', () => {
  it('keeps the Event a link opens until it is taken, once', () => {
    rememberPendingLink(`partiful-clone://e/${id}`)

    expect(takePendingLink()).toBe(`/e/${id}`)
    expect(takePendingLink()).toBeUndefined()
  })

  it('keeps nothing for a link that does not open an Event', () => {
    rememberPendingLink(`partiful-clone://e/${id}`)
    rememberPendingLink('partiful-clone://')

    expect(takePendingLink()).toBeUndefined()
  })
})

describe('pendingLinkActionOn', () => {
  it('opens the pending link when a signed-out User signs up or logs in', () => {
    expect(pendingLinkActionOn('signed-out', 'signed-in')).toBe('open')
  })

  it('forgets it when a restored Session lets the link open on its own', () => {
    expect(pendingLinkActionOn('restoring', 'signed-in')).toBe('forget')
  })

  it('forgets it on log out, so a link opened while signed in is not reopened at the next log in', () => {
    expect(pendingLinkActionOn('signed-in', 'signed-out')).toBe('forget')
  })

  it('keeps it while the app learns the User is signed out', () => {
    expect(pendingLinkActionOn('restoring', 'signed-out')).toBe('keep')
    expect(pendingLinkActionOn('signed-in', 'signed-in')).toBe('keep')
  })
})
