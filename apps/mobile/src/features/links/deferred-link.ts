// A link opened while signed out leads to Get Started first (ADR-0002). The Event Link, Cohost Link, Album Link, Card Link, Profile Link
// or Community Link (with the token of a Community Invite Link) is kept here and opened once the User has signed up or logged in.

/** The app path `/{segment}/{id}` a link opens, from a custom-scheme link, an Expo Go link or an app path. */
function appPathOfLink(link: string, segment: 'e' | 'cohost' | 'album' | 'card' | 'u' | 'c'): string | undefined {
  const match = new RegExp(`^(?:[a-z][a-z0-9+.-]*://)?(?:[^/]*/--/)?/?${segment}/([^/?#]+)`, 'i').exec(link)
  return match === null ? undefined : `/${segment}/${match[1]}`
}

/** The app path of the Community a link opens, keeping the invite token of a Community Invite Link. */
function communityPathOfLink(link: string): string | undefined {
  const path = appPathOfLink(link, 'c')
  const inviteToken = /[?&]invite=([^&#]+)/.exec(link)?.[1]
  return path === undefined || inviteToken === undefined ? path : `${path}?invite=${inviteToken}`
}

/** The app path of the Event a link opens, from a custom-scheme link, an Expo Go link or an app path. */
export const eventPathOfLink = (link: string): string | undefined => appPathOfLink(link, 'e')

let deferredPath: string | undefined

/** Keeps the app path an Event Link, Cohost Link, Album Link, Card Link, Profile Link or Community Link opens, or forgets the kept one if `link` is none of them. */
export function rememberDeferredLink(link: string): void {
  deferredPath = eventPathOfLink(link) ?? appPathOfLink(link, 'cohost') ?? appPathOfLink(link, 'album') ?? appPathOfLink(link, 'card') ?? appPathOfLink(link, 'u') ?? communityPathOfLink(link)
}

/** The kept path, which is then forgotten. */
export function takeDeferredLink(): string | undefined {
  const path = deferredPath
  deferredPath = undefined
  return path
}

export type SessionStatus = 'restoring' | 'signed-out' | 'signed-in'

/**
 * What to do with the deferred link when the Session moves from `previous` to `current`: open it
 * after sign up or log in, forget it when it opened on its own or the User logged out, else keep it.
 */
export function deferredLinkActionOn(previous: SessionStatus, current: SessionStatus): 'open' | 'forget' | 'keep' {
  if (previous === 'signed-out' && current === 'signed-in') return 'open'
  if (previous === 'restoring' && current === 'signed-in') return 'forget'
  if (previous === 'signed-in' && current === 'signed-out') return 'forget'
  return 'keep'
}
