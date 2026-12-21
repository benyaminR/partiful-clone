import { describe, expect, it } from 'vitest'
import { datePollRequestSchema, datePollSchema, datePollVotesRequestSchema, datePollWinnerRequestSchema } from './date-poll.ts'

// Saturday, January 16 and Sunday, January 17 2027, 7:00 PM in New York.
const saturday = { startsAt: '2027-01-17T00:00:00.000Z', endsAt: '2027-01-17T04:00:00.000Z' }
const sunday = { startsAt: '2027-01-18T00:00:00.000Z' }

describe('datePollRequestSchema', () => {
  it('accepts two or more Date Poll Options, each a start and an optional end, normalised to UTC', () => {
    expect(datePollRequestSchema.parse({ options: [saturday, { startsAt: '2027-01-17T19:00:00-05:00' }] })).toEqual({
      options: [saturday, sunday],
    })
  })

  it('rejects a Date Poll with fewer than two Date Poll Options', () => {
    for (const options of [[], [saturday]]) {
      expect(datePollRequestSchema.safeParse({ options }).error?.issues[0]?.message, String(options.length)).toBe('Add at least 2 dates to poll your guests')
    }
  })

  it('rejects more than ten Date Poll Options', () => {
    const options = Array.from({ length: 11 }, (_, day) => ({ startsAt: `2027-02-${String(day + 1).padStart(2, '0')}T00:00:00.000Z` }))
    expect(datePollRequestSchema.safeParse({ options }).error?.issues[0]?.message).toBe('A Date Poll has at most 10 dates')
  })

  it('rejects a Date Poll Option that ends before it starts', () => {
    const answer = datePollRequestSchema.safeParse({ options: [{ startsAt: saturday.startsAt, endsAt: '2027-01-16T23:00:00.000Z' }, sunday] })
    expect(answer.error?.issues[0]?.message).toBe('The end must be after the start')
  })

  it('rejects the same start twice', () => {
    const answer = datePollRequestSchema.safeParse({ options: [saturday, { startsAt: saturday.startsAt }] })
    expect(answer.error?.issues[0]?.message).toBe('Each date can be polled only once')
  })
})

describe('datePollVotesRequestSchema', () => {
  it('accepts any of the Date Poll Options, or none', () => {
    const optionIds = ['8c6f4c3e-1a8a-4a52-9d3e-0f5b0f1f2a11', '8c6f4c3e-1a8a-4a52-9d3e-0f5b0f1f2a12']
    expect(datePollVotesRequestSchema.parse({ optionIds })).toEqual({ optionIds })
    expect(datePollVotesRequestSchema.parse({ optionIds: [] })).toEqual({ optionIds: [] })
  })

  it('rejects an id that is not a Date Poll Option\'s', () => {
    expect(datePollVotesRequestSchema.safeParse({ optionIds: ['saturday'] }).success).toBe(false)
  })
})

describe('datePollWinnerRequestSchema', () => {
  it('accepts the Date Poll Option the Host picks', () => {
    const optionId = '8c6f4c3e-1a8a-4a52-9d3e-0f5b0f1f2a11'
    expect(datePollWinnerRequestSchema.parse({ optionId })).toEqual({ optionId })
  })
})

describe('datePollSchema', () => {
  it('accepts the Date Poll Options with their vote counts, the viewer\'s votes and the winner once picked', () => {
    const datePoll = {
      options: [
        { id: '8c6f4c3e-1a8a-4a52-9d3e-0f5b0f1f2a11', ...saturday, voteCount: 2, viewerHasVoted: true },
        { id: '8c6f4c3e-1a8a-4a52-9d3e-0f5b0f1f2a12', ...sunday, endsAt: null, voteCount: 0, viewerHasVoted: false },
      ],
      winningOptionId: null,
    }
    expect(datePollSchema.parse(datePoll)).toEqual(datePoll)
  })
})
