import type { ProfileResult } from './profile-api'

/**
 * Whether a signed-in User still has to set up their profile: first and last name are required.
 * A profile the app could not read lets the User in rather than trapping them offline.
 */
export const needsProfileSetup = (result: ProfileResult): boolean =>
  result.isSaved && (result.profile.firstName === null || result.profile.lastName === null)
