import { describe, expect, it } from 'vitest'
import { MAX_COMMENT_LENGTH, activityFeedSchema, activityFeedUpdateSchema, commentPhotoSchema, commentRequestSchema, commentSchema, describeEventChanges, mentionableUsersSchema } from './activity-feed.ts'

const comment = {
  id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  eventId: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  parentId: null,
  author: { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
  text: 'Can\'t wait!',
  gif: null,
  photo: null,
  mentions: [],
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

  it('accepts a GIF or a Comment Photo without text', () => {
    expect(commentRequestSchema.parse({ text: '', gifId: 'l0MYt5jPR6QX5pnqM' })).toEqual({ text: '', gifId: 'l0MYt5jPR6QX5pnqM' })
    expect(commentRequestSchema.parse({ photoId: comment.id })).toEqual({ text: '', photoId: comment.id })
  })

  it('rejects a Comment with neither text, a GIF nor a Comment Photo', () => {
    const answer = commentRequestSchema.safeParse({ text: ' ', mentionedUserIds: [] })

    expect(answer.success).toBe(false)
    expect(answer.error?.issues[0]?.message).toBe('Write something to post')
  })

  it('rejects a GIF that is not a Giphy id', () => {
    expect(commentRequestSchema.safeParse({ text: 'Hi', gifId: 'https://example.com/a.gif' }).success).toBe(false)
  })

  it('accepts the Users a Comment mentions', () => {
    expect(commentRequestSchema.parse({ text: '@ada hi', mentionedUserIds: [comment.author.id] }))
      .toEqual({ text: '@ada hi', mentionedUserIds: [comment.author.id] })
  })

  it('rejects a Mention of something that is not a User id, or more than 20 Mentions', () => {
    expect(commentRequestSchema.safeParse({ text: '@ada', mentionedUserIds: ['ada'] }).success).toBe(false)
    expect(commentRequestSchema.safeParse({ text: '@everyone', mentionedUserIds: Array.from({ length: 21 }, () => comment.author.id) }).success).toBe(false)
  })
})

describe('commentSchema', () => {
  it('accepts a Comment with a GIF, a Comment Photo and Mentions', () => {
    const extras = {
      ...comment,
      gif: { id: 'l0MYt5jPR6QX5pnqM', url: 'https://media.giphy.com/media/l0MYt5jPR6QX5pnqM/giphy.gif' },
      photo: { url: `/comment-photos/${comment.id}` },
      mentions: [{ id: comment.author.id, displayName: 'ada' }],
    }

    expect(commentSchema.parse(extras)).toEqual(extras)
  })
})

describe('activityFeedSchema', () => {
  it('accepts Comments with their replies, and whether the viewer may comment', () => {
    const feed = { comments: [{ ...comment, replies: [reply] }], viewerCanComment: false, photoPosts: [], eventChangePosts: [], blasts: [], datePollResultPosts: [] }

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
    const feed = { comments: [], viewerCanComment: true, photoPosts: [photoPost], eventChangePosts: [], blasts: [], datePollResultPosts: [] }

    expect(activityFeedSchema.parse(feed)).toEqual(feed)
  })

  it('rejects a Photo Post without its photo', () => {
    const { photo: _photo, ...post } = photoPost
    expect(activityFeedSchema.safeParse({ comments: [], viewerCanComment: true, photoPosts: [post], eventChangePosts: [], blasts: [], datePollResultPosts: [] }).success).toBe(false)
  })

  const eventChangePost = {
    id: '2c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f',
    kind: 'Event change',
    author: { id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', displayName: 'ada' },
    postedAt: '2027-01-10T12:00:00.000Z',
    changes: ['Date', 'Location'],
  }

  it('accepts an Event Change Post', () => {
    const feed = { comments: [], viewerCanComment: true, photoPosts: [], eventChangePosts: [eventChangePost], blasts: [], datePollResultPosts: [] }

    expect(activityFeedSchema.parse(feed)).toEqual(feed)
  })

  it('rejects an Event Change Post that names no change, or something other than the date, time or location', () => {
    for (const changes of [[], ['Title']]) {
      expect(activityFeedSchema.safeParse({ comments: [], viewerCanComment: true, photoPosts: [], eventChangePosts: [{ ...eventChangePost, changes }], blasts: [], datePollResultPosts: [] }).success, String(changes)).toBe(false)
    }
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
    const feed = { comments: [], viewerCanComment: true, photoPosts: [], eventChangePosts: [], blasts: [blast], datePollResultPosts: [] }

    expect(activityFeedSchema.parse(feed)).toEqual(feed)
  })

  it('rejects a feed without its Blasts', () => {
    expect(activityFeedSchema.safeParse({ comments: [], viewerCanComment: true, photoPosts: [], eventChangePosts: [], datePollResultPosts: [] }).success).toBe(false)
  })
})

describe('Date Poll Result Posts', () => {
  const datePollResultPost = {
    id: '3c3d4e5f-6a7b-4c8d-9e0f-1a2b3c4d5e6f',
    kind: 'Date Poll result',
    author: { id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', displayName: 'ada' },
    postedAt: '2027-01-10T12:00:00.000Z',
    startsAt: '2027-01-24T01:00:00.000Z',
    endsAt: null,
    timezone: 'America/New_York',
  }

  it('accepts a Date Poll Result Post with the date the Host picked', () => {
    const feed = { comments: [], viewerCanComment: true, photoPosts: [], eventChangePosts: [], blasts: [], datePollResultPosts: [datePollResultPost] }

    expect(activityFeedSchema.parse(feed)).toEqual(feed)
  })
})

describe('describeEventChanges', () => {
  it('names the changes in words', () => {
    expect(describeEventChanges(['Location'])).toBe('the location')
    expect(describeEventChanges(['Date', 'Time'])).toBe('the date and time')
    expect(describeEventChanges(['Date', 'Time', 'Location'])).toBe('the date, time and location')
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

describe('commentPhotoSchema', () => {
  it('accepts an uploaded Comment Photo\'s id and where the API serves it', () => {
    const photo = { id: comment.id, url: `/comment-photos/${comment.id}` }

    expect(commentPhotoSchema.parse(photo)).toEqual(photo)
  })
})

describe('mentionableUsersSchema', () => {
  it('accepts the Users a Comment may mention', () => {
    const offered = { users: [{ id: comment.author.id, displayName: 'ada' }] }

    expect(mentionableUsersSchema.parse(offered)).toEqual(offered)
  })
})
