import { findMentionQuery, insertMention, mentionedUserIds, suggestMentions } from './mentions'

const ada = { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' }
const adele = { id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'adele' }
const grace = { id: 'af1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'grace' }

describe('findMentionQuery', () => {
  it('finds the @name being typed before the cursor', () => {
    expect(findMentionQuery('Thanks @gr', 10)).toEqual({ start: 7, query: 'gr' })
  })

  it('finds a bare @ at the start of the text', () => {
    expect(findMentionQuery('@', 1)).toEqual({ start: 0, query: '' })
  })

  it('finds nothing once a space ends the name, or when @ is inside a word', () => {
    expect(findMentionQuery('@grace hi', 9)).toBeUndefined()
    expect(findMentionQuery('mail me at ada@example', 22)).toBeUndefined()
    expect(findMentionQuery('no mention', 10)).toBeUndefined()
  })
})

describe('suggestMentions', () => {
  it('suggests the mentionable Users whose name starts with the query, ignoring case', () => {
    expect(suggestMentions([ada, adele, grace], 'AD')).toEqual([ada, adele])
  })

  it('suggests every mentionable User for a bare @', () => {
    expect(suggestMentions([ada, grace], '')).toEqual([ada, grace])
  })
})

describe('insertMention', () => {
  it('replaces the @name being typed with the User\'s full name and a space, and puts the cursor after it', () => {
    expect(insertMention('Thanks @gr!', { start: 7, query: 'gr' }, grace)).toEqual({ text: 'Thanks @grace !', cursor: 14 })
  })
})

describe('mentionedUserIds', () => {
  it('keeps the picked Users whose @name is still in the text, once each', () => {
    expect(mentionedUserIds('@ada and @grace, @ada', [ada, grace, ada])).toEqual([ada.id, grace.id])
  })

  it('drops a picked User whose @name was deleted, or is only the start of a longer name', () => {
    expect(mentionedUserIds('hi @adele', [ada, adele])).toEqual([adele.id])
    expect(mentionedUserIds('hi there', [grace])).toEqual([])
  })
})
