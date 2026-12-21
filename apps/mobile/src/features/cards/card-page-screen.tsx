import * as Clipboard from 'expo-clipboard'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, Text, View } from 'react-native'
import { eventStyles } from '@/features/events/event-styles'
import { cardShare } from './card-share'
import { CardView } from './card-view'
import { useCard } from './use-card'

/** The Card a Card Link opens: its Cover, title and message on its Theme under its Effect, with Copy link and Share. No RSVP. */
export function CardPageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { card, message } = useCard(id)
  const [isCopied, setIsCopied] = useState(false)

  if (card === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="card-page-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  async function copyLink() {
    await Clipboard.setStringAsync(card!.link)
    setIsCopied(true)
  }

  async function share() {
    try {
      await Share.share(cardShare(card!))
    } catch {
      Alert.alert('Couldn\'t open the share sheet', 'Try again.')
    }
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      <CardView testID="card-page" card={card} />
      <Text testID="card-page-author" style={eventStyles.hint}>From {card.author.displayName}</Text>
      <View style={eventStyles.row}>
        <Pressable testID="card-page-copy-link" accessibilityRole="button" style={[eventStyles.secondaryButton, eventStyles.shareButton]} onPress={copyLink}>
          <Text style={eventStyles.secondaryButtonText}>{isCopied ? 'Link copied' : 'Copy link'}</Text>
        </Pressable>
        <Pressable testID="card-page-share" accessibilityRole="button" style={[eventStyles.primaryButton, eventStyles.shareButton]} onPress={share}>
          <Text style={eventStyles.primaryButtonText}>Share</Text>
        </Pressable>
      </View>
    </ScrollView>
  )
}
