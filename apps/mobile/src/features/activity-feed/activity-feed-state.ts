import type { ActivityFeed, Comment, CommentWithReplies, DatePollResultPost, EventChangePost } from '@partiful-clone/shared'

/** One entry of the Activity Feed as the Event page shows it: a Comment with its replies, an Event Change Post or a Date Poll Result Post. */
export type FeedEntry = { kind: 'Comment', comment: CommentWithReplies } | { kind: 'Event change', post: EventChangePost } | { kind: 'Date Poll result', post: DatePollResultPost }

/** The feed's Comments, Event Change Posts and Date Poll Result Posts in one chronological list, oldest first (SPEC 3.4). */
export function chronologicalFeed(feed: ActivityFeed): FeedEntry[] {
  const entries: { at: number, entry: FeedEntry }[] = [
    ...feed.comments.map((comment) => ({ at: Date.parse(comment.createdAt), entry: { kind: 'Comment', comment } as const })),
    ...feed.eventChangePosts.map((post) => ({ at: Date.parse(post.postedAt), entry: { kind: 'Event change', post } as const })),
    ...feed.datePollResultPosts.map((post) => ({ at: Date.parse(post.postedAt), entry: { kind: 'Date Poll result', post } as const })),
  ]
  // A stable sort keeps each list's own order for posts made at the same instant.
  return entries.sort((a, b) => a.at - b.at).map(({ entry }) => entry)
}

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
