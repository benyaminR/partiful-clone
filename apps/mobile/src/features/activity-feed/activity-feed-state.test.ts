import type { ActivityFeed, Comment } from '@partiful-clone/shared'
import { addPostedComment, liveActivityFeedUrl } from './activity-feed-state'

const comment: Comment = {
  id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  eventId: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  parentId: null,
  author: { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
  text: 'Doors at 7',
  gif: null,
  photo: null,
  mentions: [],
  createdAt: '2027-01-16T00:00:00.000Z',
}
const later: Comment = { ...comment, id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', text: 'Bring snacks?', createdAt: '2027-01-16T01:00:00.000Z' }
const reply: Comment = { ...comment, id: 'af1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', parentId: comment.id, text: 'Perfect', createdAt: '2027-01-16T02:00:00.000Z' }

const feed: ActivityFeed = { comments: [{ ...comment, replies: [] }], viewerCanComment: true }

describe('addPostedComment', () => {
  it('adds a new Comment after the earlier ones, with no replies yet', () => {
    expect(addPostedComment(feed, later).comments).toEqual([{ ...comment, replies: [] }, { ...later, replies: [] }])
  })

  it('adds a reply under the Comment it replies to', () => {
    expect(addPostedComment(feed, reply).comments).toEqual([{ ...comment, replies: [reply] }])
  })

  it('adds a Comment only once, when both its post and its live update arrive', () => {
    expect(addPostedComment(addPostedComment(feed, reply), reply)).toEqual(addPostedComment(feed, reply))
    expect(addPostedComment(feed, comment)).toBe(feed)
  })

  it('keeps whether the viewer may comment', () => {
    expect(addPostedComment({ ...feed, viewerCanComment: false }, later).viewerCanComment).toBe(false)
  })
})

describe('liveActivityFeedUrl', () => {
  it('is the Event\'s live Activity Feed socket on the API, over ws or wss', () => {
    expect(liveActivityFeedUrl('http://localhost:4000', comment.eventId)).toBe(`ws://localhost:4000/events/${comment.eventId}/activity-feed/live`)
    expect(liveActivityFeedUrl('https://api.example.com', comment.eventId)).toBe(`wss://api.example.com/events/${comment.eventId}/activity-feed/live`)
  })
})
