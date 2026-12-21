import { formatJoinDate, profileShare } from './profile-share'

const link = 'partiful-clone://u/6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10'

describe('profileShare', () => {
  it('sends the Profile Link with the User\'s name in the message', () => {
    expect(profileShare({ firstName: 'Ada', lastName: 'Lovelace', link })).toEqual({
      title: 'Ada Lovelace',
      message: `Ada Lovelace on Partiful Clone ${link}`,
    })
  })

  it('sends only the Profile Link for a User who has not set up their name', () => {
    expect(profileShare({ firstName: null, lastName: null, link })).toEqual({ title: 'Profile', message: link })
  })
})

describe('formatJoinDate', () => {
  it('shows the month and year the User joined', () => {
    expect(formatJoinDate('2026-12-15T12:00:00.000Z')).toBe('Joined December 2026')
  })
})
