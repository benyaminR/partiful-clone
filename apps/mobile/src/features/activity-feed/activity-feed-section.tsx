import { describeEventChanges, formatEventTime, type Comment, type CommentWithReplies, type DatePollResultPost, type EventChangePost } from '@partiful-clone/shared'
import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { eventStyles } from '@/features/events/event-styles'
import { chronologicalFeed } from './activity-feed-state'
import { useActivityFeed } from './use-activity-feed'

/**
 * The Event's Activity Feed: its Comments, each with its replies, its Event Change Posts and Date Poll Result Posts in chronological order,
 * live while the page is open.
 * Hosts, Cohosts and Going or Maybe Guests get the composer and can reply to a Comment; everyone else reads only.
 */
export function ActivityFeedSection({ eventId }: { eventId: string }) {
  const { feed, message, post } = useActivityFeed(eventId)
  const [replyingTo, setReplyingTo] = useState<Comment>()

  if (feed === undefined) {
    return message === undefined ? null : <Text testID="activity-feed-error" style={eventStyles.error}>{message}</Text>
  }

  return (
    <View testID="activity-feed" style={eventStyles.card}>
      <Text style={eventStyles.cardTitle}>Activity Feed</Text>
      {feed.comments.length === 0 && <Text style={eventStyles.hint}>No Comments yet.</Text>}
      {chronologicalFeed(feed).map((entry) => {
        switch (entry.kind) {
          case 'Event change': return <EventChangePostView key={entry.post.id} post={entry.post} />
          case 'Date Poll result': return <DatePollResultPostView key={entry.post.id} post={entry.post} />
          case 'Comment': return (
            <CommentWithRepliesView
              key={entry.comment.id} comment={entry.comment} canReply={feed.viewerCanComment} onReply={() => setReplyingTo(entry.comment)}
            />
          )
        }
      })}
      {feed.viewerCanComment
        ? (
            <CommentComposer
              replyingTo={replyingTo} onCancelReply={() => setReplyingTo(undefined)}
              onPost={async (text) => {
                const refusal = await post({ text, parentId: replyingTo?.id })
                if (refusal === undefined) setReplyingTo(undefined)
                return refusal
              }}
            />
          )
        : <Text testID="activity-feed-read-only" style={eventStyles.hint}>Only Hosts and Going or Maybe Guests can comment.</Text>}
    </View>
  )
}

/** A Comment and its replies, indented under it. */
function CommentWithRepliesView({ comment, canReply, onReply }: { comment: CommentWithReplies, canReply: boolean, onReply: () => void }) {
  return (
    <View testID={`comment-${comment.id}`} style={{ gap: 6, marginTop: 8 }}>
      <CommentView comment={comment} />
      {comment.replies.map((reply) => (
        <View key={reply.id} testID={`comment-${reply.id}`} style={{ marginLeft: 20 }}>
          <CommentView comment={reply} />
        </View>
      ))}
      {canReply && (
        <Pressable testID={`comment-reply-${comment.id}`} accessibilityRole="button" onPress={onReply}>
          <Text style={eventStyles.textButton}>Reply</Text>
        </Pressable>
      )}
    </View>
  )
}

/** An Event Change Post, e.g. "ada changed the date and location". */
function EventChangePostView({ post }: { post: EventChangePost }) {
  return (
    <Text testID={`event-change-post-${post.id}`} style={[eventStyles.hint, { marginTop: 8 }]}>
      {post.author.displayName} changed {describeEventChanges(post.changes)}
    </Text>
  )
}

/** A Date Poll Result Post, e.g. "ada picked the date: Sat, Jan 23, 2027 · 8:00 PM EST". */
function DatePollResultPostView({ post }: { post: DatePollResultPost }) {
  return (
    <Text testID={`date-poll-result-post-${post.id}`} style={[eventStyles.hint, { marginTop: 8 }]}>
      {post.author.displayName} picked the date: {formatEventTime(post)}
    </Text>
  )
}

function CommentView({ comment }: { comment: Comment }) {
  return (
    <View>
      <Text style={eventStyles.label}>{comment.author.displayName}</Text>
      <Text style={eventStyles.detail}>{comment.text}</Text>
    </View>
  )
}

/** Writes a Comment, or a reply to `replyingTo`, and posts it. `onPost` gives the message to show if it was refused. */
function CommentComposer({ replyingTo, onCancelReply, onPost }: {
  replyingTo: Comment | undefined
  onCancelReply: () => void
  onPost: (text: string) => Promise<string | undefined>
}) {
  const [text, setText] = useState('')
  const [isPosting, setIsPosting] = useState(false)
  const [message, setMessage] = useState<string>()
  const canPost = text.trim().length > 0 && !isPosting

  async function submit() {
    setIsPosting(true)
    const refusal = await onPost(text)
    setIsPosting(false)
    setMessage(refusal)
    if (refusal === undefined) setText('')
  }

  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      {replyingTo !== undefined && (
        <View style={eventStyles.headerRow}>
          <Text style={eventStyles.hint}>Replying to {replyingTo.author.displayName}</Text>
          <Pressable testID="comment-cancel-reply" accessibilityRole="button" onPress={onCancelReply}>
            <Text style={eventStyles.textButton}>Cancel</Text>
          </Pressable>
        </View>
      )}
      <TextInput
        testID="comment-input" style={eventStyles.input} multiline value={text} onChangeText={setText}
        placeholder={replyingTo === undefined ? 'Write a Comment' : 'Write a reply'}
      />
      {message !== undefined && <Text testID="comment-error" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="comment-post" accessibilityRole="button" disabled={!canPost}
        style={[eventStyles.primaryButton, !canPost && eventStyles.disabled]} onPress={submit}
      >
        <Text style={eventStyles.primaryButtonText}>Post</Text>
      </Pressable>
    </View>
  )
}
