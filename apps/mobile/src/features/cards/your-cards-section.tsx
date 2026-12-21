import { router } from 'expo-router'
import { Pressable, Text, View } from 'react-native'
import { CoverImage } from '@/features/covers/cover-image'
import { eventStyles } from '@/features/events/event-styles'
import { useYourCards } from './use-your-cards'

/** Your Cards on the Profile tab: the Cards the User made, newest first, each opening its Card page, and Create a Card. */
export function YourCardsSection() {
  const { cards, message } = useYourCards()
  return (
    <View testID="your-cards" style={[eventStyles.card, { alignSelf: 'stretch' }]}>
      <Text style={eventStyles.cardTitle}>Your Cards</Text>
      {cards?.length === 0 && <Text style={eventStyles.hint}>Make a Card to share a message with anyone.</Text>}
      {cards?.map((card) => (
        <Pressable
          key={card.id} testID={`your-card-${card.id}`} accessibilityRole="button" style={eventStyles.cardRow}
          onPress={() => router.push(`/card/${card.id}`)}
        >
          <CoverImage cover={card.cover} style={eventStyles.cardCover} />
          <View style={eventStyles.cardDetails}>
            <Text style={eventStyles.detail} numberOfLines={1}>{card.title}</Text>
            {card.message !== '' && <Text style={eventStyles.hint} numberOfLines={1}>{card.message}</Text>}
          </View>
        </Pressable>
      ))}
      {message !== undefined && <Text testID="your-cards-error" style={eventStyles.error}>{message}</Text>}
      <Pressable testID="create-card" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={() => router.push('/new-card')}>
        <Text style={eventStyles.secondaryButtonText}>Create a Card</Text>
      </Pressable>
    </View>
  )
}
