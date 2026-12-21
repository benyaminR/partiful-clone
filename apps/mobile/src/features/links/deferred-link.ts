// A link opened while signed out leads to Get Started first (ADR-0002). The Event, Cohost Link or Photo Album
// it opens is kept here and opened once the User has signed up or logged in.

/** The app path of the Event a link opens, from a custom-scheme link, an Expo Go link or an app path. */
export function eventPathOfLink(link: string): string | undefined {
  const match = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^/]*\/--\/)?\/?e\/([^/?#]+)/i.exec(link)
  return match === null ? undefined : `/e/${match[1]}`
}

/** The app path of the Cohost Link a link opens, from a custom-scheme link, an Expo Go link or an app path. */
function cohostLinkPathOfLink(link: string): string | undefined {
  const match = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^/]*\/--\/)?\/?cohost\/([^/?#]+)/i.exec(link)
  return match === null ? undefined : `/cohost/${match[1]}`
}

/** The app path of the Photo Album an Album Link opens, from a custom-scheme link, an Expo Go link or an app path. */
function albumPathOfLink(link: string): string | undefined {
  const match = /^(?:[a-z][a-z0-9+.-]*:\/\/)?(?:[^/]*\/--\/)?\/?album\/([^/?#]+)/i.exec(link)
  return match === null ? undefined : `/album/${match[1]}`
}

let deferredPath: string | undefined

/** Keeps the Event, Cohost Link or Photo Album `link` opens, or forgets the kept one if it opens none. */
export function rememberDeferredLink(link: string): void {
  deferredPath = eventPathOfLink(link) ?? cohostLinkPathOfLink(link) ?? albumPathOfLink(link)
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
