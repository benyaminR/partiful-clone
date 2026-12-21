import type { Card, Cover } from '@partiful-clone/shared'
import { StyleSheet, Text } from 'react-native'
import { CoverImage } from '@/features/covers/cover-image'
import type { PickedCover } from '@/features/covers/picked-cover'
import { EffectOverlay } from '@/features/events/effect-overlay'
import { eventStyles } from '@/features/events/event-styles'
import { ThemeBackground } from '@/features/events/theme-background'
import { THEME_LOOKS } from '@/features/events/themes'

/** A Card as everyone who opens it sees it: its Cover, title and message on its Theme, under its Effect. No RSVP. */
export function CardView({ card, testID }: {
  card: Pick<Card, 'title' | 'message' | 'theme' | 'effect'> & { cover: Cover | PickedCover | null }
  testID?: string
}) {
  const look = THEME_LOOKS[card.theme]
  return (
    <ThemeBackground testID={testID} theme={card.theme} style={styles.card}>
      <CoverImage testID="card-cover" cover={card.cover} />
      <Text testID="card-title" style={[eventStyles.title, { color: look.textColor }]}>{card.title}</Text>
      {card.message !== '' && <Text testID="card-message" style={[eventStyles.description, { color: look.textColor }]}>{card.message}</Text>}
      <EffectOverlay effect={card.effect} />
    </ThemeBackground>
  )
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, padding: 20, gap: 12 },
})
