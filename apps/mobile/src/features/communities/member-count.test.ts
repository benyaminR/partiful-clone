import { formatMemberCount } from './member-count'

describe('formatMemberCount', () => {
  it('counts one member in the singular', () => {
    expect(formatMemberCount(1)).toBe('1 member')
  })

  it('counts any other number of members in the plural', () => {
    expect(formatMemberCount(0)).toBe('0 members')
    expect(formatMemberCount(12)).toBe('12 members')
  })
})
