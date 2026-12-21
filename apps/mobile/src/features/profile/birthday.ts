import type { BirthdayMonthDay } from '@partiful-clone/shared'

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

/** A birthday as it is shown, month and day only, e.g. "March 14": the year is private. */
export function formatBirthday(birthday: BirthdayMonthDay | string): string {
  const { month, day } = typeof birthday === 'string' ? toMonthDay(birthday) : birthday
  return `${MONTHS[month - 1]} ${day}`
}

/** A stored `YYYY-MM-DD` birthday as a local date, for the birthday picker. */
export function parseBirthday(birthday: string): Date {
  const [year = 0, month = 1, day = 1] = birthday.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function toMonthDay(birthday: string): BirthdayMonthDay {
  const date = parseBirthday(birthday)
  return { month: date.getMonth() + 1, day: date.getDate() }
}
