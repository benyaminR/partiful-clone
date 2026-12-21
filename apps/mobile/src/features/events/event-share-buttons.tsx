import type { Event } from '@partiful-clone/shared'
import * as Clipboard from 'expo-clipboard'
import { useState } from 'react'
import { Alert, Pressable, Share, Text, View } from 'react-native'
import { API_URL } from '@/features/health/api-url'
import { eventInviteShare, eventPreviewPageUrl } from './event-invite'
import { eventStyles } from './event-styles'

/** Opens the native share sheet (Messages, WhatsApp, Email, …) with the Event's invite and Event Preview Page. */
export async function shareEvent(event: Pick<Event, 'id' | 'title'>): Promise<void> {
  try {
    await Share.share(eventInviteShare(API_URL, event))
  } catch {
    Alert.alert('Couldn\'t open the share sheet', 'Try again.')
  }
}

/** Copy link and Share, for a Published Event's page. */
export function EventShareButtons({ event }: { event: Pick<Event, 'id' | 'title'> }) {
  const [isCopied, setIsCopied] = useState(false)

  async function copyLink() {
    await Clipboard.setStringAsync(eventPreviewPageUrl(API_URL, event.id))
    setIsCopied(true)
  }

  return (
    <View style={eventStyles.row}>
      <Pressable testID="event-page-copy-link" accessibilityRole="button" style={[eventStyles.secondaryButton, eventStyles.shareButton]} onPress={copyLink}>
        <Text style={eventStyles.secondaryButtonText}>{isCopied ? 'Link copied' : 'Copy link'}</Text>
      </Pressable>
      <Pressable testID="event-page-share" accessibilityRole="button" style={[eventStyles.primaryButton, eventStyles.shareButton]} onPress={() => shareEvent(event)}>
        <Text style={eventStyles.primaryButtonText}>Share</Text>
      </Pressable>
    </View>
  )
}
