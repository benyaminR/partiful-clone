import { eventPathOfLink, deferredLinkActionOn, rememberDeferredLink, takeDeferredLink } from './deferred-link'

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

describe('rememberDeferredLink', () => {
  it('keeps the Event a link opens until it is taken, once', () => {
    rememberDeferredLink(`partiful-clone://e/${id}`)

    expect(takeDeferredLink()).toBe(`/e/${id}`)
    expect(takeDeferredLink()).toBeUndefined()
  })

  it('keeps the Cohost Link a link opens, to open after sign up or log in', () => {
    rememberDeferredLink('partiful-clone://cohost/abc123')

    expect(takeDeferredLink()).toBe('/cohost/abc123')
  })

  it('keeps the Photo Album an Album Link opens, to open after sign up or log in', () => {
    rememberDeferredLink(`partiful-clone://album/${id}`)

    expect(takeDeferredLink()).toBe(`/album/${id}`)
  })

  it('keeps the Card a Card Link opens, to open after sign up or log in', () => {
    rememberDeferredLink(`partiful-clone://card/${id}`)

    expect(takeDeferredLink()).toBe(`/card/${id}`)
  })

  it('keeps the profile a Profile Link opens, to open after sign up or log in', () => {
    rememberDeferredLink(`partiful-clone://u/${id}`)

    expect(takeDeferredLink()).toBe(`/u/${id}`)
  })

  it('keeps the Community a Community Link opens', () => {
    rememberDeferredLink(`partiful-clone://c/${id}`)

    expect(takeDeferredLink()).toBe(`/c/${id}`)
  })

  it('keeps the invite token of a Community Invite Link, so the User can join after sign up or log in', () => {
    rememberDeferredLink(`partiful-clone://c/${id}?invite=abc123`)

    expect(takeDeferredLink()).toBe(`/c/${id}?invite=abc123`)
  })

  it('keeps nothing for a link that does not open an Event', () => {
    rememberDeferredLink(`partiful-clone://e/${id}`)
    rememberDeferredLink('partiful-clone://')

    expect(takeDeferredLink()).toBeUndefined()
  })
})

describe('deferredLinkActionOn', () => {
  it('opens the deferred link when a signed-out User signs up or logs in', () => {
    expect(deferredLinkActionOn('signed-out', 'signed-in')).toBe('open')
  })

  it('forgets it when a restored Session lets the link open on its own', () => {
    expect(deferredLinkActionOn('restoring', 'signed-in')).toBe('forget')
  })

  it('forgets it on log out, so a link opened while signed in is not reopened at the next log in', () => {
    expect(deferredLinkActionOn('signed-in', 'signed-out')).toBe('forget')
  })

  it('keeps it while the app learns the User is signed out', () => {
    expect(deferredLinkActionOn('restoring', 'signed-out')).toBe('keep')
    expect(deferredLinkActionOn('signed-in', 'signed-in')).toBe('keep')
  })
})
