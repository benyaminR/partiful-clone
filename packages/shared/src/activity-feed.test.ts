import { describe, expect, it } from 'vitest'
import { MAX_COMMENT_LENGTH, activityFeedSchema, activityFeedUpdateSchema, commentRequestSchema } from './activity-feed.ts'

const comment = {
  id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  eventId: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  parentId: null,
  author: { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
  text: 'Can\'t wait!',
  createdAt: '2027-01-16T00:00:00.000Z',
}

const reply = { ...comment, id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', parentId: comment.id, text: 'Same!' }

describe('commentRequestSchema', () => {
  it('accepts a Comment\'s text, trimmed', () => {
    expect(commentRequestSchema.parse({ text: '  See you there  ' })).toEqual({ text: 'See you there' })
  })

  it('accepts a reply to a Comment', () => {
    expect(commentRequestSchema.parse({ text: 'Same!', parentId: comment.id })).toEqual({ text: 'Same!', parentId: comment.id })
  })

  it('rejects an empty or blank Comment', () => {
    for (const text of ['', '   ']) {
      const answer = commentRequestSchema.safeParse({ text })
      expect(answer.success, text).toBe(false)
      expect(answer.error?.issues[0]?.message).toBe('Write something to post')
    }
  })

  it('rejects a Comment longer than 2000 characters', () => {
    expect(MAX_COMMENT_LENGTH).toBe(2000)
    expect(commentRequestSchema.safeParse({ text: 'a'.repeat(2000) }).success).toBe(true)

    const answer = commentRequestSchema.safeParse({ text: 'a'.repeat(2001) })

    expect(answer.error?.issues[0]?.message).toBe('A Comment is at most 2000 characters')
  })

  it('rejects a reply to something that is not a Comment id', () => {
    expect(commentRequestSchema.safeParse({ text: 'Same!', parentId: 'nope' }).success).toBe(false)
  })
})

describe('activityFeedSchema', () => {
  it('accepts Comments with their replies, and whether the viewer may comment', () => {
    const feed = { comments: [{ ...comment, replies: [reply] }], viewerCanComment: false }

    expect(activityFeedSchema.parse(feed)).toEqual(feed)
  })
})

describe('activityFeedUpdateSchema', () => {
  it('accepts a Comment posted while the Event page is open', () => {
    const update = { kind: 'Comment posted', comment: reply }

    expect(activityFeedUpdateSchema.parse(update)).toEqual(update)
  })

  it('rejects an update of an unknown kind', () => {
    expect(activityFeedUpdateSchema.safeParse({ kind: 'Typing', comment }).success).toBe(false)
  })
})
