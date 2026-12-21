import type { Comment, CommentPhoto, CommentRequest, CommentWithReplies, Gif } from '@partiful-clone/shared'
import { useState } from 'react'
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { eventStyles } from '@/features/events/event-styles'
import { GifPicker } from '@/features/gifs/gif-picker'
import { useIsGifPickerAvailable } from '@/features/gifs/use-gifs'
import { API_URL } from '@/features/health/api-url'
import type { PickedPhoto } from '@/features/profile/profile-api'
import { pickCommentPhoto } from './comment-photo-picker'
import { findMentionQuery, insertMention, mentionedUserIds, suggestMentions, type MentionableUser } from './mentions'
import { useActivityFeed, useMentionableUsers } from './use-activity-feed'

/** What the composer posts: the Comment, without the Comment it replies to. */
type ComposedComment = Omit<CommentRequest, 'parentId'>

/**
 * The Event's Activity Feed: its Comments in chronological order, each with its replies, live while the page is open.
 * Hosts, Cohosts and Going or Maybe Guests get the composer and can reply to a Comment; everyone else reads only.
 */
export function ActivityFeedSection({ eventId }: { eventId: string }) {
  const { feed, message, post, uploadPhoto } = useActivityFeed(eventId)
  const mentionableUsers = useMentionableUsers(eventId, feed?.viewerCanComment ?? false)
  const [replyingTo, setReplyingTo] = useState<Comment>()

  if (feed === undefined) {
    return message === undefined ? null : <Text testID="activity-feed-error" style={eventStyles.error}>{message}</Text>
  }

  return (
    <View testID="activity-feed" style={eventStyles.card}>
      <Text style={eventStyles.cardTitle}>Activity Feed</Text>
      {feed.comments.length === 0 && <Text style={eventStyles.hint}>No Comments yet.</Text>}
      {feed.comments.map((comment) => (
        <CommentWithRepliesView
          key={comment.id} comment={comment} canReply={feed.viewerCanComment} onReply={() => setReplyingTo(comment)}
        />
      ))}
      {feed.viewerCanComment
        ? (
            <CommentComposer
              replyingTo={replyingTo} onCancelReply={() => setReplyingTo(undefined)} mentionableUsers={mentionableUsers} uploadPhoto={uploadPhoto}
              onPost={async (composed) => {
                const refusal = await post({ ...composed, parentId: replyingTo?.id })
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

function CommentView({ comment }: { comment: Comment }) {
  return (
    <View style={{ gap: 4 }}>
      <Text style={eventStyles.label}>{comment.author.displayName}</Text>
      {comment.text !== '' && <Text style={eventStyles.detail}>{comment.text}</Text>}
      {comment.gif !== null && (
        <Image testID={`comment-gif-${comment.id}`} source={{ uri: comment.gif.url }} style={styles.commentImage} resizeMode="contain" accessibilityLabel="GIF" />
      )}
      {comment.photo !== null && (
        <Image testID={`comment-photo-${comment.id}`} source={{ uri: `${API_URL}${comment.photo.url}` }} style={styles.commentImage} resizeMode="cover" />
      )}
    </View>
  )
}

/**
 * Writes a Comment, or a reply to `replyingTo`, with an optional GIF (when the GIF picker is available), Comment Photo
 * and @mentions, and posts it. `onPost` gives the message to show if it was refused.
 */
function CommentComposer({ replyingTo, onCancelReply, mentionableUsers, uploadPhoto, onPost }: {
  replyingTo: Comment | undefined
  onCancelReply: () => void
  mentionableUsers: MentionableUser[]
  uploadPhoto: (photo: PickedPhoto) => Promise<{ photo: CommentPhoto } | { message: string }>
  onPost: (comment: ComposedComment) => Promise<string | undefined>
}) {
  const [text, setText] = useState('')
  const [cursor, setCursor] = useState(0)
  const [pickedMentions, setPickedMentions] = useState<MentionableUser[]>([])
  const [gif, setGif] = useState<Gif>()
  const [photo, setPhoto] = useState<{ uploaded: CommentPhoto, localUri: string }>()
  const [isPickingGif, setIsPickingGif] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isPosting, setIsPosting] = useState(false)
  const [message, setMessage] = useState<string>()
  const isGifPickerAvailable = useIsGifPickerAvailable()
  const canPost = (text.trim().length > 0 || gif !== undefined || photo !== undefined) && !isPosting && !isUploading

  const mentionQuery = findMentionQuery(text, cursor)
  const suggestions = mentionQuery === undefined ? [] : suggestMentions(mentionableUsers, mentionQuery.query)

  function mention(user: MentionableUser) {
    if (mentionQuery === undefined) return
    const completed = insertMention(text, mentionQuery, user)
    setText(completed.text)
    setCursor(completed.cursor)
    setPickedMentions((picked) => [...picked, user])
  }

  async function attachPhoto() {
    const picked = await pickCommentPhoto()
    if (picked === undefined) return
    setIsUploading(true)
    const result = await uploadPhoto(picked)
    setIsUploading(false)
    if ('message' in result) return setMessage(result.message)
    setMessage(undefined)
    setPhoto({ uploaded: result.photo, localUri: picked.uri })
  }

  async function submit() {
    setIsPosting(true)
    const refusal = await onPost({
      text,
      ...(gif === undefined ? {} : { gifId: gif.id }),
      ...(photo === undefined ? {} : { photoId: photo.uploaded.id }),
      mentionedUserIds: mentionedUserIds(text, pickedMentions),
    })
    setIsPosting(false)
    setMessage(refusal)
    if (refusal !== undefined) return
    setText('')
    setPickedMentions([])
    setGif(undefined)
    setPhoto(undefined)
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
      {suggestions.length > 0 && (
        <View testID="mention-suggestions" style={styles.suggestions}>
          {suggestions.map((user) => (
            <Pressable key={user.id} testID={`mention-suggestion-${user.id}`} accessibilityRole="button" style={styles.suggestion} onPress={() => mention(user)}>
              <Text style={eventStyles.detail}>@{user.displayName}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <TextInput
        testID="comment-input" style={eventStyles.input} multiline value={text}
        onChangeText={(changed) => {
          setText(changed)
          // The selection event may come after the text changes; until then, the cursor is assumed at the end of the text.
          setCursor(changed.length)
        }}
        onSelectionChange={({ nativeEvent }) => setCursor(nativeEvent.selection.end)}
        placeholder={replyingTo === undefined ? 'Write a Comment' : 'Write a reply'}
      />
      {gif !== undefined && (
        <ComposerPreview testID="comment-picked-gif" uri={gif.previewUrl} onRemove={() => setGif(undefined)} />
      )}
      {photo !== undefined && (
        <ComposerPreview testID="comment-picked-photo" uri={photo.localUri} onRemove={() => setPhoto(undefined)} />
      )}
      <View style={styles.tools}>
        {isGifPickerAvailable && (
          <Pressable testID="comment-add-gif" accessibilityRole="button" onPress={() => setIsPickingGif(true)}>
            <Text style={eventStyles.textButton}>GIF</Text>
          </Pressable>
        )}
        <Pressable testID="comment-add-photo" accessibilityRole="button" disabled={isUploading} onPress={attachPhoto}>
          <Text style={eventStyles.textButton}>{isUploading ? 'Uploading…' : 'Photo'}</Text>
        </Pressable>
      </View>
      {message !== undefined && <Text testID="comment-error" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="comment-post" accessibilityRole="button" disabled={!canPost}
        style={[eventStyles.primaryButton, !canPost && eventStyles.disabled]} onPress={submit}
      >
        <Text style={eventStyles.primaryButtonText}>Post</Text>
      </Pressable>
      {isGifPickerAvailable && <GifPicker isVisible={isPickingGif} onClose={() => setIsPickingGif(false)} onPick={setGif} />}
    </View>
  )
}

/** A GIF or photo attached to the Comment being written, with a button to remove it. */
function ComposerPreview({ testID, uri, onRemove }: { testID: string, uri: string, onRemove: () => void }) {
  return (
    <View testID={testID} style={styles.attached}>
      <Image source={{ uri }} style={styles.attachedImage} />
      <Pressable testID={`${testID}-remove`} accessibilityRole="button" onPress={onRemove}>
        <Text style={eventStyles.textButton}>Remove</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  commentImage: { width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: '#eee' },
  suggestions: { borderWidth: 1, borderColor: '#ccc', borderRadius: 12, overflow: 'hidden' },
  suggestion: { paddingHorizontal: 14, paddingVertical: 10 },
  tools: { flexDirection: 'row', gap: 16 },
  attached: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  attachedImage: { width: 72, height: 72, borderRadius: 8, backgroundColor: '#eee' },
})
