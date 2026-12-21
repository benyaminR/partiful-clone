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
    const feed = { comments: [{ ...comment, replies: [reply] }], viewerCanComment: false, photoPosts: [], blasts: [] }

    expect(activityFeedSchema.parse(feed)).toEqual(feed)
  })

  const photoPost = {
    id: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
    kind: 'Photo',
    author: { id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', displayName: 'ada' },
    postedAt: '2027-01-15T22:00:00.000Z',
    photo: { id: '0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9', url: '/photos/0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9' },
  }

  it('accepts a Photo Post', () => {
    const feed = { comments: [], viewerCanComment: true, photoPosts: [photoPost], blasts: [] }

    expect(activityFeedSchema.parse(feed)).toEqual(feed)
  })

  it('rejects a Photo Post without its photo', () => {
    const { photo: _photo, ...post } = photoPost
    expect(activityFeedSchema.safeParse({ comments: [], viewerCanComment: true, photoPosts: [post], blasts: [] }).success).toBe(false)
  })

  it('accepts the Blasts the viewer got, pinned above the Comments', () => {
    const blast = {
      id: '2e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
      kind: 'Blast',
      eventId: comment.eventId,
      author: comment.author,
      text: 'Doors at 7',
      imageUrl: null,
      recipients: ['Going', 'Maybe'],
      recipientCount: 2,
      postedAt: '2027-01-15T22:00:00.000Z',
      replies: [reply],
    }
    const feed = { comments: [], viewerCanComment: true, photoPosts: [], blasts: [blast] }

    expect(activityFeedSchema.parse(feed)).toEqual(feed)
  })

  it('rejects a feed without its Blasts', () => {
    expect(activityFeedSchema.safeParse({ comments: [], viewerCanComment: true, photoPosts: [] }).success).toBe(false)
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
