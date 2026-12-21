import { describe, expect, it } from 'vitest'
import { activityFeedSchema } from './activity-feed.ts'

describe('activityFeedSchema', () => {
  const photoPost = {
    id: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b',
    kind: 'Photo',
    author: { id: '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d', displayName: 'ada' },
    postedAt: '2027-01-15T22:00:00.000Z',
    photo: { id: '0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9', url: '/photos/0b1c2d3e-4f50-4617-8293-a4b5c6d7e8f9' },
  }

  it('accepts a Photo Post', () => {
    expect(activityFeedSchema.parse({ posts: [photoPost] })).toEqual({ posts: [photoPost] })
  })

  it('rejects a Photo Post without its photo', () => {
    const { photo: _photo, ...post } = photoPost
    expect(activityFeedSchema.safeParse({ posts: [post] }).success).toBe(false)
  })
})
