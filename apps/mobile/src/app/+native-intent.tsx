import { rememberPendingLink } from '@/features/links/pending-link'

/** Every incoming link passes through here; the Event it opens is kept in case the User must sign in first. */
export function redirectSystemPath({ path }: { path: string, initial: boolean }): string {
  try {
    rememberPendingLink(path)
  } catch {
    // Keeping the link is best effort; the link itself still opens.
  }
  return path
}
