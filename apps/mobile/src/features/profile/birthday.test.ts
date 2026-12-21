import { formatBirthday, parseBirthday } from './birthday'

describe('formatBirthday', () => {
  it('shows the month and day of another User\'s birthday', () => {
    expect(formatBirthday({ month: 3, day: 14 })).toBe('March 14')
  })

  it('shows the User\'s own birthday without its year', () => {
    expect(formatBirthday('1990-12-01')).toBe('December 1')
  })
})

describe('parseBirthday', () => {
  it('turns a stored birthday into the date the picker shows', () => {
    const date = parseBirthday('1990-03-14')

    expect([date.getFullYear(), date.getMonth(), date.getDate()]).toEqual([1990, 2, 14])
  })
})
