import { BLAST_RECIPIENT_CHOICES, type BlastRecipientChoice } from '@partiful-clone/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { sendBlast, uploadBlastImage } from '@/features/activity-feed/activity-feed-api'
import { useSession } from '@/features/auth/session-provider'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import { choosePhotoAlbumPhoto } from '@/features/photo-album/photo-album-photo-picker'
import type { PickedPhoto } from '@/features/profile/profile-api'
import { blastRecipientsLabel, toggleBlastRecipients } from './blast-recipients'

/**
 * The Blast composer, opened from Blast on the Host Action Bar: the Blast's text, an optional image and its Blast Recipients by
 * Guest Status. Sending gives each recipient a Notification and pins the Blast to their Activity Feed.
 */
export function BlastComposerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const [text, setText] = useState('')
  const [recipients, setRecipients] = useState<BlastRecipientChoice[]>(['All'])
  const [image, setImage] = useState<PickedPhoto>()
  const [isSending, setIsSending] = useState(false)
  const [message, setMessage] = useState<string>()
  const canSend = text.trim().length > 0 && recipients.length > 0 && !isSending

  async function send() {
    setIsSending(true)
    const uploaded = image === undefined ? undefined : await uploadBlastImage(API_URL, id, image, authorizedFetch)
    if (uploaded !== undefined && !uploaded.isOk) {
      setIsSending(false)
      setMessage(uploaded.message)
      return
    }
    const result = await sendBlast(API_URL, id, { text, recipients, imageId: uploaded?.imageId }, authorizedFetch)
    setIsSending(false)
    if (result.isOk) router.back()
    else setMessage(result.message)
  }

  return (
    <ScrollView testID="blast-composer" contentContainerStyle={eventStyles.scroll}>
      <Text style={eventStyles.label}>Send to</Text>
      <View style={eventStyles.tabs}>
        {BLAST_RECIPIENT_CHOICES.map((each) => {
          const isPicked = recipients.includes(each)
          return (
            <Pressable
              key={each} testID={`blast-recipients-${each.toLowerCase()}`} accessibilityRole="checkbox" accessibilityState={{ checked: isPicked }}
              style={[eventStyles.tab, isPicked && eventStyles.tabSelected]} onPress={() => setRecipients(toggleBlastRecipients(recipients, each))}
            >
              <Text style={[eventStyles.tabText, isPicked && eventStyles.tabTextSelected]}>{each}</Text>
            </Pressable>
          )
        })}
      </View>
      <Text testID="blast-recipients-summary" style={eventStyles.hint}>
        {recipients.length === 0 ? 'Pick who gets the Blast' : `Goes to: ${blastRecipientsLabel(recipients)}`}
      </Text>
      <TextInput
        testID="blast-text" style={[eventStyles.input, eventStyles.multiline]} multiline value={text} onChangeText={setText}
        placeholder="Write a Blast"
      />
      {image === undefined
        ? (
            <Pressable testID="blast-add-image" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={async () => setImage(await choosePhotoAlbumPhoto())}>
              <Text style={eventStyles.secondaryButtonText}>Add image</Text>
            </Pressable>
          )
        : (
            <View style={{ gap: 8 }}>
              <Image source={{ uri: image.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 12 }} resizeMode="cover" accessibilityIgnoresInvertColors />
              <Pressable testID="blast-remove-image" accessibilityRole="button" onPress={() => setImage(undefined)}>
                <Text style={eventStyles.textButton}>Remove image</Text>
              </Pressable>
            </View>
          )}
      {message !== undefined && <Text testID="blast-error" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="blast-send" accessibilityRole="button" disabled={!canSend}
        style={[eventStyles.primaryButton, !canSend && eventStyles.disabled]} onPress={send}
      >
        <Text style={eventStyles.primaryButtonText}>{isSending ? 'Sending…' : 'Send Blast'}</Text>
      </Pressable>
    </ScrollView>
  )
}
