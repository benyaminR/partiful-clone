import type { DatePoll } from '@partiful-clone/shared'
import type { EventEditorInput } from './event-editor-input'
import { eventTimeLabel, formatVoteCount, isSameDatePoll, readDatePollInput, readPolledEventEditorInput, toDatePollOptionInputs, toggleDatePollVote, viewerDatePollVotes } from './date-poll-input'

const timezone = 'America/New_York'

// Friday, January 22, 7:00 PM to 11:00 PM, and Saturday, January 23, 8:00 PM, in New York.
const friday = { date: '2027-01-22', startTime: '19:00', endTime: '23:00' }
const saturday = { date: '2027-01-23', startTime: '20:00', endTime: '' }

const datePoll: DatePoll = {
  options: [
    { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b11', startsAt: '2027-01-23T00:00:00.000Z', endsAt: '2027-01-23T04:00:00.000Z', voteCount: 2, viewerHasVoted: true },
    { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b12', startsAt: '2027-01-24T01:00:00.000Z', endsAt: null, voteCount: 1, viewerHasVoted: false },
  ],
  winningOptionId: null,
}

describe('readDatePollInput', () => {
  it('reads each Date Poll Option\'s date and times, in the Event\'s timezone, as UTC instants', () => {
    expect(readDatePollInput([saturday, friday], timezone)).toEqual({
      isValid: true,
      request: { options: [{ startsAt: '2027-01-24T01:00:00.000Z' }, { startsAt: '2027-01-23T00:00:00.000Z', endsAt: '2027-01-23T04:00:00.000Z' }] },
    })
  })

  it('asks for at least two dates', () => {
    expect(readDatePollInput([friday], timezone)).toEqual({ isValid: false, message: 'Add at least 2 dates to poll your guests' })
  })

  it('names a date it can\'t read', () => {
    expect(readDatePollInput([friday, { ...saturday, date: '23/01/2027' }], timezone)).toEqual({ isValid: false, message: 'Enter the start date as YYYY-MM-DD' })
  })
})

describe('readPolledEventEditorInput', () => {
  const input: EventEditorInput = {
    title: 'Rooftop drinks', startDate: '', startTime: '', endDate: '', endTime: '', timezone, locationText: '', locationCoordinates: null, locationCity: null,
    description: '', titleFont: 'Classic', theme: 'Midnight', effect: 'None', capacity: '', waitlistEnabled: false, plusOneLimit: 0, customFields: [], sections: [],
    requiresGuestApproval: false,
  }

  it('gives the Event its soonest Date Poll Option\'s date until the Host picks one, and the Date Poll to save', () => {
    const reading = readPolledEventEditorInput(input, [saturday, friday])
    expect(reading).toMatchObject({
      isValid: true,
      request: {
        event: { title: 'Rooftop drinks', startsAt: '2027-01-23T00:00:00.000Z', endsAt: '2027-01-23T04:00:00.000Z' },
        datePoll: { options: [{ startsAt: '2027-01-24T01:00:00.000Z' }, { startsAt: '2027-01-23T00:00:00.000Z', endsAt: '2027-01-23T04:00:00.000Z' }] },
      },
    })
  })

  it('names the Date Poll\'s problem first', () => {
    expect(readPolledEventEditorInput(input, [saturday])).toEqual({ isValid: false, message: 'Add at least 2 dates to poll your guests' })
  })

  it('names the Event\'s other problems', () => {
    expect(readPolledEventEditorInput({ ...input, title: ' ' }, [saturday, friday])).toEqual({ isValid: false, message: 'Give your Event a title' })
  })
})

describe('toDatePollOptionInputs', () => {
  it('fills the Date Poll Options in as the Host entered them', () => {
    expect(toDatePollOptionInputs(datePoll, timezone)).toEqual([friday, saturday])
  })
})

describe('isSameDatePoll', () => {
  it('tells whether the Host changed the Date Poll Options, so saving keeps the votes when they did not', () => {
    const request = { options: [{ startsAt: '2027-01-24T01:00:00.000Z' }, { startsAt: '2027-01-23T00:00:00.000Z', endsAt: '2027-01-23T04:00:00.000Z' }] }
    expect(isSameDatePoll(datePoll, request)).toBe(true)
    expect(isSameDatePoll(datePoll, { options: [request.options[0]!, { startsAt: '2027-01-23T00:00:00.000Z' }] })).toBe(false)
    expect(isSameDatePoll(null, request)).toBe(false)
  })
})

describe('Date Poll Votes', () => {
  it('starts from the viewer\'s votes', () => {
    expect(viewerDatePollVotes(datePoll)).toEqual(['9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b11'])
  })

  it('adds a vote on a date that works, and takes back one that does not any more', () => {
    expect(toggleDatePollVote(['a'], 'b')).toEqual(['a', 'b'])
    expect(toggleDatePollVote(['a', 'b'], 'a')).toEqual(['b'])
  })
})

describe('formatVoteCount', () => {
  it('counts the votes a Date Poll Option has', () => {
    expect(formatVoteCount(0)).toBe('No votes yet')
    expect(formatVoteCount(1)).toBe('1 vote')
    expect(formatVoteCount(3)).toBe('3 votes')
  })
})

describe('eventTimeLabel', () => {
  it('shows Date TBD while the Date Poll has no winner', () => {
    expect(eventTimeLabel({ startsAt: '2027-01-23T00:00:00.000Z', endsAt: null, timezone, isDateTbd: true })).toBe('Date TBD')
  })

  it('shows the date and time once there is one', () => {
    expect(eventTimeLabel({ startsAt: '2027-01-24T01:00:00.000Z', endsAt: null, timezone, isDateTbd: false })).toBe('Sat, Jan 23, 2027 · 8:00 PM EST')
  })
})
