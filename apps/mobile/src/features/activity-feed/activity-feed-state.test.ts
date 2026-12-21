import type { ActivityFeed, Blast, Comment } from '@partiful-clone/shared'
import { addBlastReply, addPostedComment, liveActivityFeedUrl } from './activity-feed-state'

const comment: Comment = {
  id: '6f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  eventId: '7f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
  parentId: null,
  author: { id: '8f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', displayName: 'ada' },
  text: 'Doors at 7',
  createdAt: '2027-01-16T00:00:00.000Z',
}
const later: Comment = { ...comment, id: '9f1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', text: 'Bring snacks?', createdAt: '2027-01-16T01:00:00.000Z' }
const reply: Comment = { ...comment, id: 'af1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', parentId: comment.id, text: 'Perfect', createdAt: '2027-01-16T02:00:00.000Z' }

const feed: ActivityFeed = { comments: [{ ...comment, replies: [] }], viewerCanComment: true, photoPosts: [], blasts: [] }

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

describe('addBlastReply', () => {
  const blast: Blast = {
    id: 'bf1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10',
    kind: 'Blast',
    eventId: comment.eventId,
    author: comment.author,
    text: 'Doors at 7',
    imageUrl: null,
    recipients: ['Going'],
    recipientCount: 2,
    postedAt: '2027-01-16T00:00:00.000Z',
    replies: [],
  }
  const blastReply: Comment = { ...comment, id: 'cf1c1f9e-3c1a-4a51-9f40-0d3e4a3f6b10', parentId: blast.id, text: 'See you' }

  it('adds a reply under the Blast it replies to', () => {
    expect(addBlastReply({ ...feed, blasts: [blast] }, blastReply).blasts).toEqual([{ ...blast, replies: [blastReply] }])
  })

  it('adds a reply only once', () => {
    const once = addBlastReply({ ...feed, blasts: [blast] }, blastReply)
    expect(addBlastReply(once, blastReply)).toEqual(once)
  })
})
