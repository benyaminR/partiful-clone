import type { ActivityFeed, Comment } from '@partiful-clone/shared'

/**
 * The Activity Feed with a newly posted Comment in it: a Comment after the earlier ones, a reply under the Comment it
 * replies to. A Comment already in the feed is left alone, since its poster gets it both as the post's answer and live.
 */
export function addPostedComment(feed: ActivityFeed, posted: Comment): ActivityFeed {
  const isInFeed = feed.comments.some(({ id, replies }) => id === posted.id || replies.some((reply) => reply.id === posted.id))
  if (isInFeed) return feed
  if (posted.parentId === null) return { ...feed, comments: [...feed.comments, { ...posted, replies: [] }] }
  return {
    ...feed,
    comments: feed.comments.map((comment) => comment.id === posted.parentId ? { ...comment, replies: [...comment.replies, posted] } : comment),
  }
}

/** The Activity Feed with a newly posted reply under the Blast it replies to, once only. */
export function addBlastReply(feed: ActivityFeed, posted: Comment): ActivityFeed {
  return {
    ...feed,
    blasts: feed.blasts.map((blast) => blast.id !== posted.parentId || blast.replies.some(({ id }) => id === posted.id)
      ? blast
      : { ...blast, replies: [...blast.replies, posted] }),
  }
}

/** The WebSocket URL of the Event's live Activity Feed on the API at `apiUrl`. */
export const liveActivityFeedUrl = (apiUrl: string, eventId: string): string =>
  `${apiUrl.replace(/^http/, 'ws')}/events/${eventId}/activity-feed/live`
