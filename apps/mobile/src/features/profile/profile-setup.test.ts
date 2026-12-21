import type { OwnProfile } from '@partiful-clone/shared'
import { needsProfileSetup } from './profile-setup'

const profile: OwnProfile = {
  id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', email: 'ada@example.com', firstName: null, lastName: null,
  avatarUrl: null, birthday: null, phone: null, joinedAt: '2026-12-21T09:00:00.000Z',
}

describe('needsProfileSetup', () => {
  it('sends a User without a name to profile setup', () => {
    expect(needsProfileSetup({ isSaved: true, profile })).toBe(true)
  })

  it('lets a User with a first and last name through', () => {
    expect(needsProfileSetup({ isSaved: true, profile: { ...profile, firstName: 'Ada', lastName: 'Lovelace' } })).toBe(false)
  })

  it('does not hold a User at profile setup when the profile could not be read', () => {
    expect(needsProfileSetup({ isSaved: false, message: 'Can\'t reach the server. Try again.' })).toBe(false)
  })
})
