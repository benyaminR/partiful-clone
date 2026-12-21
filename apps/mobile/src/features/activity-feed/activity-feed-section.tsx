import {
  describeEventChanges, formatEventTime, type Blast, type Comment, type CommentPhoto, type CommentRequest, type CommentWithReplies, type DatePollResultPost,
  type EventChangePost, type Gif,
} from '@partiful-clone/shared'
import { useState } from 'react'
import { Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { blastRecipientsLabel } from '@/features/blasts/blast-recipients'
import { eventStyles } from '@/features/events/event-styles'
import { GifPicker } from '@/features/gifs/gif-picker'
import { useIsGifPickerAvailable } from '@/features/gifs/use-gifs'
import { API_URL } from '@/features/health/api-url'
import type { PickedPhoto } from '@/features/profile/profile-api'
import { chronologicalFeed } from './activity-feed-state'
import { pickCommentPhoto } from './comment-photo-picker'
import { findMentionQuery, insertMention, mentionedUserIds, suggestMentions, type MentionableUser } from './mentions'
import { useActivityFeed, useMentionableUsers } from './use-activity-feed'

/** What the composer posts: the Comment, without the Comment it replies to. */
type ComposedComment = Omit<CommentRequest, 'parentId'>

/**
 * The Event's Activity Feed: the Blasts the viewer got pinned on top, each with its replies, then its Comments, each
 * with its replies, its Event Change Posts and Date Poll Result Posts in chronological order, live while the page is open.
 * Hosts, Cohosts and Going or Maybe Guests get the composer and can reply to a Comment; everyone else reads only.
 * Anyone who sees a Blast can reply to it.
 */
export function ActivityFeedSection({ eventId }: { eventId: string }) {
  const { feed, message, post, uploadPhoto, replyToBlast } = useActivityFeed(eventId)
  const mentionableUsers = useMentionableUsers(eventId, feed?.viewerCanComment ?? false)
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
  const canPost = hasContent(text, gif, photo) && !isPosting && !isUploading

  const mentionQuery = findMentionQuery(text, cursor)
  const suggestions = mentionQuery === undefined ? [] : suggestMentions(mentionableUsers, mentionQuery.query)

  function mention(user: MentionableUser) {
    if (mentionQuery === undefined) return
    const completed = insertMention(text, mentionQuery, user)
    setText(completed.text)
    setCursor(completed.cursor)
    setPickedMentions((picked) => [...picked, user])
  }

  async function pickPhoto() {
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
      <MentionSuggestions suggestions={suggestions} onMention={mention} />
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
      <ComposerPreviews gif={gif} photo={photo} onRemoveGif={() => setGif(undefined)} onRemovePhoto={() => setPhoto(undefined)} />
      <ComposerTools
        isGifPickerAvailable={isGifPickerAvailable} isUploading={isUploading} onAddGif={() => setIsPickingGif(true)} onAddPhoto={pickPhoto}
      />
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

/** Whether the Comment being written has anything to post: text, a GIF or a Comment Photo. */
const hasContent = (text: string, gif: Gif | undefined, photo: { uploaded: CommentPhoto } | undefined) =>
  text.trim().length > 0 || gif !== undefined || photo !== undefined

/** The Users matching the @name being typed, to pick one to mention. Hidden when none match. */
function MentionSuggestions({ suggestions, onMention }: { suggestions: MentionableUser[], onMention: (user: MentionableUser) => void }) {
  if (suggestions.length === 0) return null
  return (
    <View testID="mention-suggestions" style={styles.suggestions}>
      {suggestions.map((user) => (
        <Pressable key={user.id} testID={`mention-suggestion-${user.id}`} accessibilityRole="button" style={styles.suggestion} onPress={() => onMention(user)}>
          <Text style={eventStyles.detail}>@{user.displayName}</Text>
        </Pressable>
      ))}
    </View>
  )
}

/** The GIF and Comment Photo picked for the Comment being written, each with a button to remove it. */
function ComposerPreviews({ gif, photo, onRemoveGif, onRemovePhoto }: {
  gif: Gif | undefined
  photo: { localUri: string } | undefined
  onRemoveGif: () => void
  onRemovePhoto: () => void
}) {
  return (
    <>
      {gif !== undefined && <ComposerPreview testID="comment-picked-gif" uri={gif.previewUrl} onRemove={onRemoveGif} />}
      {photo !== undefined && <ComposerPreview testID="comment-picked-photo" uri={photo.localUri} onRemove={onRemovePhoto} />}
    </>
  )
}

/** The composer's buttons to add a GIF (when the GIF picker is available) and a Comment Photo. */
function ComposerTools({ isGifPickerAvailable, isUploading, onAddGif, onAddPhoto }: {
  isGifPickerAvailable: boolean
  isUploading: boolean
  onAddGif: () => void
  onAddPhoto: () => void
}) {
  return (
    <View style={styles.tools}>
      {isGifPickerAvailable && (
        <Pressable testID="comment-add-gif" accessibilityRole="button" onPress={onAddGif}>
          <Text style={eventStyles.textButton}>GIF</Text>
        </Pressable>
      )}
      <Pressable testID="comment-add-photo" accessibilityRole="button" disabled={isUploading} onPress={onAddPhoto}>
        <Text style={eventStyles.textButton}>{isUploading ? 'Uploading…' : 'Photo'}</Text>
      </Pressable>
    </View>
  )
}

/** A GIF or photo attached to the Comment being written, with a button to remove it. */
function ComposerPreview({ testID, uri, onRemove }: { testID: string, uri: string, onRemove: () => void }) {
  return (
    <View testID={testID} style={styles.picked}>
      <Image source={{ uri }} style={styles.pickedImage} />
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
  picked: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pickedImage: { width: 72, height: 72, borderRadius: 8, backgroundColor: '#eee' },
})
