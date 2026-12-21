import type { Blast, Comment, CommentWithReplies } from '@partiful-clone/shared'
import { useState } from 'react'
import { Image, Pressable, Text, TextInput, View } from 'react-native'
import { blastRecipientsLabel } from '@/features/blasts/blast-recipients'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { useActivityFeed } from './use-activity-feed'

/**
 * The Event's Activity Feed: the Blasts the viewer got pinned on top, each with its replies, then its Comments in
 * chronological order, each with its replies, live while the page is open. Hosts, Cohosts and Going or Maybe Guests get
 * the composer and can reply to a Comment; everyone else reads only. Anyone who sees a Blast can reply to it.
 */
export function ActivityFeedSection({ eventId }: { eventId: string }) {
  const { feed, message, post, replyToBlast } = useActivityFeed(eventId)
  const [replyingTo, setReplyingTo] = useState<Comment>()

  if (feed === undefined) {
    return message === undefined ? null : <Text testID="activity-feed-error" style={eventStyles.error}>{message}</Text>
  }

  return (
    <View testID="activity-feed" style={eventStyles.card}>
      <Text style={eventStyles.cardTitle}>Activity Feed</Text>
      {feed.blasts.map((blast) => (
        <PinnedBlast key={blast.id} blast={blast} onReply={(text) => replyToBlast(blast.id, text)} />
      ))}
      {feed.comments.length === 0 && <Text style={eventStyles.hint}>No Comments yet.</Text>}
      {feed.comments.map((comment) => (
        <CommentWithRepliesView
          key={comment.id} comment={comment} canReply={feed.viewerCanComment} onReply={() => setReplyingTo(comment)}
        />
      ))}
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

/** A Blast pinned on top of the feed, with its image, who it went to, its replies and a box to reply. */
function PinnedBlast({ blast, onReply }: { blast: Blast, onReply: (text: string) => Promise<string | undefined> }) {
  const [text, setText] = useState('')
  const [isPosting, setIsPosting] = useState(false)
  const [message, setMessage] = useState<string>()
  const canPost = text.trim().length > 0 && !isPosting

  async function submit() {
    setIsPosting(true)
    const refusal = await onReply(text)
    setIsPosting(false)
    setMessage(refusal)
    if (refusal === undefined) setText('')
  }

  return (
    <View testID={`blast-${blast.id}`} style={[eventStyles.card, { marginTop: 8, backgroundColor: '#fff8e1' }]}>
      <View style={eventStyles.headerRow}>
        <Text style={eventStyles.label}>📌 Blast from {blast.author.displayName}</Text>
        <Text style={eventStyles.hint}>To {blastRecipientsLabel(blast.recipients)}</Text>
      </View>
      <Text style={eventStyles.detail}>{blast.text}</Text>
      {blast.imageUrl !== null && (
        <Image
          testID={`blast-image-${blast.id}`} source={{ uri: `${API_URL}${blast.imageUrl}` }}
          style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12 }} resizeMode="cover" accessibilityIgnoresInvertColors
        />
      )}
      {blast.replies.map((reply) => (
        <View key={reply.id} testID={`comment-${reply.id}`} style={{ marginLeft: 20 }}>
          <CommentView comment={reply} />
        </View>
      ))}
      <View style={eventStyles.row}>
        <TextInput
          testID={`blast-reply-input-${blast.id}`} style={[eventStyles.input, { flex: 1 }]} value={text} onChangeText={setText}
          placeholder="Reply to the Blast"
        />
        <Pressable testID={`blast-reply-post-${blast.id}`} accessibilityRole="button" disabled={!canPost} style={!canPost && eventStyles.disabled} onPress={submit}>
          <Text style={eventStyles.textButton}>Reply</Text>
        </Pressable>
      </View>
      {message !== undefined && <Text testID={`blast-reply-error-${blast.id}`} style={eventStyles.error}>{message}</Text>}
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
