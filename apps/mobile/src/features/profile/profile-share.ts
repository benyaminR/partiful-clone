import type { UserProfile } from '@partiful-clone/shared'

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** What the native share sheet sends for a profile: the User's name, then their Profile Link. */
export function profileShare({ firstName, lastName, link }: Pick<UserProfile, 'firstName' | 'lastName' | 'link'>): { title: string, message: string } {
  const name = `${firstName ?? ''} ${lastName ?? ''}`.trim()
  return name === '' ? { title: 'Profile', message: link } : { title: name, message: `${name} on Partiful Clone ${link}` }
}

/** When a User joined, as their profile shows it, e.g. "Joined December 2026". */
export function formatJoinDate(joinedAt: string): string {
  const joined = new Date(joinedAt)
  return `Joined ${MONTHS[joined.getMonth()]} ${joined.getFullYear()}`
}
