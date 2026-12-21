import type { Effect } from '@partiful-clone/shared'
import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated'

type Motion = 'fall' | 'rise' | 'twinkle'

/** What each Effect draws, in which colours, and how its pieces move. */
const EFFECT_PIECES: Record<Exclude<Effect, 'None'>, { glyphs: string[], colours: string[], motion: Motion }> = {
  Confetti: { glyphs: ['▬', '■', '●', '▲'], colours: ['#ff4f79', '#ffd23f', '#3bceac', '#5d8bf4', '#ee6c4d'], motion: 'fall' },
  Snow: { glyphs: ['❄', '•', '❅'], colours: ['#ffffff'], motion: 'fall' },
  Hearts: { glyphs: ['♥', '❤'], colours: ['#ff4f79'], motion: 'rise' },
  Sparkles: { glyphs: ['✦', '✧', '✨'], colours: ['#ffd23f'], motion: 'twinkle' },
  Bubbles: { glyphs: ['○', '◯'], colours: ['#8fd3ff'], motion: 'rise' },
  Stars: { glyphs: ['★', '☆', '✶'], colours: ['#ffe066'], motion: 'twinkle' },
}

const PIECE_COUNT = 18

/** The Effect's animated pieces, drawn over the Event page without catching touches. Nothing for None. */
export function EffectOverlay({ effect }: { effect: Effect }) {
  const [size, setSize] = useState({ width: 0, height: 0 })
  if (effect === 'None') return null

  const { glyphs, colours, motion } = EFFECT_PIECES[effect]
  return (
    <View
      testID="event-effect" style={styles.overlay}
      onLayout={({ nativeEvent }) => setSize({ width: nativeEvent.layout.width, height: nativeEvent.layout.height })}
    >
      {size.height > 0 && Array.from({ length: PIECE_COUNT }, (_, index) => (
        <Piece
          key={`${effect}-${index}`} index={index} motion={motion} size={size}
          glyph={glyphs[index % glyphs.length]!}
          colour={colours[index % colours.length]!}
        />
      ))}
    </View>
  )
}

/** A spread that looks random but stays put between renders: the `index`-th of `PIECE_COUNT` evenly mixed values in [0, 1). */
const spread = (index: number, salt: number) => ((index * 7 + salt * 3) % PIECE_COUNT) / PIECE_COUNT

function Piece({ index, motion, size, glyph, colour }: {
  index: number
  motion: Motion
  size: { width: number, height: number }
  glyph: string
  colour: string
}) {
  const progress = useSharedValue(0)
  const left = spread(index, 0) * (size.width - 20)
  const top = spread(index, 1) * (size.height - 20)
  const duration = 3000 + spread(index, 2) * 3000
  const delay = spread(index, 3) * duration

  useEffect(() => {
    const cycle = motion === 'twinkle'
      ? withSequence(withTiming(1, { duration: duration / 2 }), withTiming(0, { duration: duration / 2 }))
      : withSequence(withTiming(1, { duration, easing: Easing.linear }), withTiming(0, { duration: 0 }))
    progress.value = withDelay(delay, withRepeat(cycle, -1))
  }, [progress, motion, duration, delay])

  const animatedStyle = useAnimatedStyle(() => {
    if (motion === 'twinkle') return { top, opacity: progress.value, transform: [{ scale: 0.6 + progress.value * 0.6 }] }
    const travel = size.height + 60
    const y = motion === 'fall' ? -30 + progress.value * travel : size.height + 30 - progress.value * travel
    return { top: y, opacity: 0.9, transform: [{ rotate: `${progress.value * 360}deg` }] }
  })

  return (
    <Animated.View style={[styles.piece, { left }, animatedStyle]}>
      <Text style={[styles.glyph, { color: colour, fontSize: 12 + spread(index, 4) * 14 }]}>{glyph}</Text>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, pointerEvents: 'none' },
  piece: { position: 'absolute' },
  glyph: { fontWeight: '700' },
})
