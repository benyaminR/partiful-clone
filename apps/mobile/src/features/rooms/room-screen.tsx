import type { Gif, RoomMessage, RoomMessageRequest, RoomPhoto } from '@partiful-clone/shared'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, FlatList, Image, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { findMentionQuery, insertMention, mentionedUserIds, suggestMentions, type MentionableUser } from '@/features/activity-feed/mentions'
import { eventStyles } from '@/features/events/event-styles'
import { GifPicker } from '@/features/gifs/gif-picker'
import { useIsGifPickerAvailable } from '@/features/gifs/use-gifs'
import { API_URL } from '@/features/health/api-url'
import type { PickedPhoto } from '@/features/profile/profile-api'
import { pickRoomPhoto } from './room-photo-picker'
import { useCommunityRooms, useMentionableMembers, useRoomHistory } from './use-room'

/**
 * A Room of a Community: its Room Messages, newest at the bottom, live while the screen is open, with older ones read
 * as the Community Member scrolls up. Who may post gets the composer; in Announcements only the Owner and Admins do.
 */
export function RoomScreen() {
  const { id, roomId } = useLocalSearchParams<{ id: string, roomId: string }>()
  const { rooms } = useCommunityRooms(id)
  const room = rooms?.find((each) => each.id === roomId)
  const { history, message, isLoadingOlder, loadOlder, post, uploadPhoto } = useRoomHistory(roomId)
  const mentionableUsers = useMentionableMembers(id)

  return (
    <KeyboardAvoidingView style={eventStyles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      <Stack.Screen options={{ title: room === undefined ? 'Room' : `# ${room.name}` }} />
      {history === undefined
        ? (
            <View style={eventStyles.centered}>
              {message === undefined ? <ActivityIndicator /> : <Text testID="room-error" style={eventStyles.error}>{message}</Text>}
            </View>
          )
        : (
            <FlatList
              testID="room-messages" inverted data={history.messages} keyExtractor={({ id: messageId }) => messageId}
              contentContainerStyle={styles.messages}
              renderItem={({ item }) => <RoomMessageView message={item} />}
              onEndReached={() => { void loadOlder() }} onEndReachedThreshold={0.3}
              ListFooterComponent={isLoadingOlder ? <ActivityIndicator /> : undefined}
              ListEmptyComponent={<Text testID="room-empty" style={eventStyles.hint}>No Room Messages yet. Say hi!</Text>}
            />
          )}
      {room !== undefined && (room.viewerCanPost
        ? <RoomMessageComposer mentionableUsers={mentionableUsers} uploadPhoto={uploadPhoto} onPost={post} />
        : (
            <Text testID="room-read-only" style={[eventStyles.hint, styles.readOnly]}>
              {room.onlyAdminsPost ? 'Only the Owner and Admins post here.' : 'Join the Community to post here.'}
            </Text>
          ))}
    </KeyboardAvoidingView>
  )
}

function RoomMessageView({ message }: { message: RoomMessage }) {
  return (
    <View testID={`room-message-${message.id}`} style={{ gap: 4 }}>
      <Text style={eventStyles.label}>{message.author.displayName}</Text>
      {message.text !== '' && <Text style={eventStyles.detail}>{message.text}</Text>}
      {message.gif !== null && (
        <Image testID={`room-message-gif-${message.id}`} source={{ uri: message.gif.url }} style={styles.image} resizeMode="contain" accessibilityLabel="GIF" />
      )}
      {message.photo !== null && (
        <Image testID={`room-message-photo-${message.id}`} source={{ uri: `${API_URL}${message.photo.url}` }} style={styles.image} resizeMode="cover" />
      )}
    </View>
  )
}

/**
 * Writes a Room Message with an optional GIF (when the GIF picker is available), Room Photo and @mentions of other
 * Community Members, and posts it. `onPost` gives the message to show if it was refused.
 */
function RoomMessageComposer({ mentionableUsers, uploadPhoto, onPost }: {
  mentionableUsers: MentionableUser[]
  uploadPhoto: (photo: PickedPhoto) => Promise<{ photo: RoomPhoto } | { message: string }>
  onPost: (request: RoomMessageRequest) => Promise<string | undefined>
}) {
  const [text, setText] = useState('')
  const [cursor, setCursor] = useState(0)
  const [pickedMentions, setPickedMentions] = useState<MentionableUser[]>([])
  const [gif, setGif] = useState<Gif>()
  const [photo, setPhoto] = useState<{ uploaded: RoomPhoto, localUri: string }>()
  const [isPickingGif, setIsPickingGif] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isPosting, setIsPosting] = useState(false)
  const [message, setMessage] = useState<string>()
  const isGifPickerAvailable = useIsGifPickerAvailable()
  const canPost = hasRoomMessageContent(text, gif, photo) && !isPosting && !isUploading

  const mentionQuery = findMentionQuery(text, cursor)

  function mention(user: MentionableUser) {
    if (mentionQuery === undefined) return
    const completed = insertMention(text, mentionQuery, user)
    setText(completed.text)
    setCursor(completed.cursor)
    setPickedMentions((picked) => [...picked, user])
  }

  async function pickPhoto() {
    const picked = await pickRoomPhoto()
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
    <View style={styles.composer}>
      {mentionQuery !== undefined && <MentionSuggestions suggestions={suggestMentions(mentionableUsers, mentionQuery.query)} onMention={mention} />}
      {gif !== undefined && <PickedImage testID="room-picked-gif" uri={gif.previewUrl} onRemove={() => setGif(undefined)} />}
      {photo !== undefined && <PickedImage testID="room-picked-photo" uri={photo.localUri} onRemove={() => setPhoto(undefined)} />}
      {message !== undefined && <Text testID="room-message-error" style={eventStyles.error}>{message}</Text>}
      <View style={styles.composerRow}>
        {isGifPickerAvailable && (
          <Pressable testID="room-add-gif" accessibilityRole="button" onPress={() => setIsPickingGif(true)}>
            <Text style={eventStyles.textButton}>GIF</Text>
          </Pressable>
        )}
        <AddPhotoButton isUploading={isUploading} onPress={pickPhoto} />
        <TextInput
          testID="room-message-input" style={[eventStyles.input, styles.input]} multiline value={text}
          onChangeText={(changed) => {
            setText(changed)
            // The selection event may come after the text changes; until then, the cursor is assumed at the end of the text.
            setCursor(changed.length)
          }}
          onSelectionChange={({ nativeEvent }) => setCursor(nativeEvent.selection.end)}
          placeholder="Write a Room Message"
        />
        <Pressable testID="room-message-send" accessibilityRole="button" disabled={!canPost} style={!canPost && eventStyles.disabled} onPress={submit}>
          <Text style={eventStyles.textButton}>Send</Text>
        </Pressable>
      </View>
      {isGifPickerAvailable && <GifPicker isVisible={isPickingGif} onClose={() => setIsPickingGif(false)} onPick={setGif} />}
    </View>
  )
}

/** Whether the Room Message being written has text, a GIF or a Room Photo to post. */
function hasRoomMessageContent(text: string, gif: Gif | undefined, photo: { uploaded: RoomPhoto, localUri: string } | undefined): boolean {
  return text.trim().length > 0 || gif !== undefined || photo !== undefined
}

/** The Community Members whose names match the @mention being written, to pick one from. */
function MentionSuggestions({ suggestions, onMention }: { suggestions: MentionableUser[], onMention: (user: MentionableUser) => void }) {
  if (suggestions.length === 0) return null
  return (
    <View testID="room-mention-suggestions" style={styles.suggestions}>
      {suggestions.map((user) => (
        <Pressable key={user.id} testID={`room-mention-suggestion-${user.id}`} accessibilityRole="button" style={styles.suggestion} onPress={() => onMention(user)}>
          <Text style={eventStyles.detail}>@{user.displayName}</Text>
        </Pressable>
      ))}
    </View>
  )
}

/** Picks a photo to attach as a Room Photo; shows `…` while it uploads. */
function AddPhotoButton({ isUploading, onPress }: { isUploading: boolean, onPress: () => void }) {
  return (
    <Pressable testID="room-add-photo" accessibilityRole="button" disabled={isUploading} onPress={onPress}>
      <Text style={eventStyles.textButton}>{isUploading ? '…' : 'Photo'}</Text>
    </Pressable>
  )
}

/** A GIF or Room Photo attached to the Room Message being written, with a button to remove it. */
function PickedImage({ testID, uri, onRemove }: { testID: string, uri: string, onRemove: () => void }) {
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
  messages: { flexGrow: 1, padding: 16, gap: 16 },
  image: { width: '100%', aspectRatio: 4 / 3, borderRadius: 12, backgroundColor: '#eee' },
  readOnly: { padding: 16, textAlign: 'center' },
  composer: { gap: 8, padding: 12, borderTopWidth: 1, borderTopColor: '#eee' },
  composerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  input: { flex: 1, paddingVertical: 8 },
  suggestions: { borderWidth: 1, borderColor: '#ccc', borderRadius: 12, overflow: 'hidden' },
  suggestion: { paddingHorizontal: 14, paddingVertical: 10 },
  picked: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pickedImage: { width: 72, height: 72, borderRadius: 8, backgroundColor: '#eee' },
})
