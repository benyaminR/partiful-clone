import { blastRecipientsLabel, toggleBlastRecipients } from './blast-recipients'

describe('toggleBlastRecipients', () => {
  it('adds a Guest Status to the recipients, in the picker\'s order', () => {
    expect(toggleBlastRecipients(['Maybe'], 'Going')).toEqual(['Going', 'Maybe'])
  })

  it('takes a picked Guest Status back out', () => {
    expect(toggleBlastRecipients(['Going', 'Maybe'], 'Going')).toEqual(['Maybe'])
  })

  it('makes All the only choice, since it already reaches every Guest Status', () => {
    expect(toggleBlastRecipients(['Going', 'Invited'], 'All')).toEqual(['All'])
  })

  it('swaps All for a single Guest Status picked after it', () => {
    expect(toggleBlastRecipients(['All'], 'Waitlisted')).toEqual(['Waitlisted'])
  })
})

describe('blastRecipientsLabel', () => {
  it('names who the Blast goes to', () => {
    expect(blastRecipientsLabel(['All'])).toBe('All Guests')
    expect(blastRecipientsLabel(['Going'])).toBe('Going')
    expect(blastRecipientsLabel(['Going', 'Maybe', 'Waitlisted'])).toBe('Going, Maybe and Waitlisted')
  })
})
