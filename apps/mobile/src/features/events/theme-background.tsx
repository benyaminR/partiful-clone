import type { Theme } from '@partiful-clone/shared'
import type { ReactNode } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { THEME_LOOKS } from './themes'

/** A View painted with `theme`'s solid colour, gradient or texture. */
export function ThemeBackground({ theme, style, children, testID }: {
  theme: Theme
  style?: StyleProp<ViewStyle>
  children?: ReactNode
  testID?: string
}) {
  return (
    <View testID={testID} style={[styles.background, style]}>
      <View style={[StyleSheet.absoluteFill, THEME_LOOKS[theme].background]} />
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  background: { overflow: 'hidden' },
})
