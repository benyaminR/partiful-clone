import { THEMES, type Theme } from '@partiful-clone/shared'
import type { ViewStyle } from 'react-native'

/** How a Theme paints the Event page: its background, and the text colour that reads on it. */
export interface ThemeLook {
  background: ViewStyle
  textColor: string
  /** A softer colour for secondary text such as the Host line. */
  hintColor: string
}

const DARK_TEXT = { textColor: '#111', hintColor: '#444' }
const LIGHT_TEXT = { textColor: '#fff', hintColor: 'rgba(255, 255, 255, 0.75)' }

/** Every Theme's look. Gradients and textures are CSS background images React Native draws natively. */
export const THEME_LOOKS: Record<Theme, ThemeLook> = {
  Midnight: { background: { backgroundColor: '#14132b' }, ...LIGHT_TEXT },
  Blush: { background: { backgroundColor: '#f9d5dc' }, ...DARK_TEXT },
  Lemon: { background: { backgroundColor: '#fff3a3' }, ...DARK_TEXT },
  Forest: { background: { backgroundColor: '#1f4d3a' }, ...LIGHT_TEXT },
  Sunset: { background: { backgroundColor: '#ff7e5f', backgroundImage: 'linear-gradient(160deg, #ff7e5f, #feb47b 55%, #ffd194)' }, ...DARK_TEXT },
  Ocean: { background: { backgroundColor: '#1a4f8b', backgroundImage: 'linear-gradient(180deg, #0f2c59, #1a6fb0 60%, #4fc3dc)' }, ...LIGHT_TEXT },
  Aurora: { background: { backgroundColor: '#2b1055', backgroundImage: 'linear-gradient(135deg, #2b1055, #7597de 50%, #43e5a4)' }, ...LIGHT_TEXT },
  Peach: { background: { backgroundColor: '#ffd3c2', backgroundImage: 'linear-gradient(200deg, #fff1eb, #ffd3c2 50%, #f8a5c2)' }, ...DARK_TEXT },
  Dots: {
    background: { backgroundColor: '#fdf6e3', backgroundImage: 'radial-gradient(circle, #e7b9a5 18%, transparent 22%)', backgroundSize: '22px 22px' },
    ...DARK_TEXT,
  },
  Stripes: {
    background: {
      backgroundColor: '#e3f1ff',
      backgroundImage: 'repeating-linear-gradient(45deg, #e3f1ff 0px, #e3f1ff 14px, #c8e1fb 14px, #c8e1fb 28px)',
    },
    ...DARK_TEXT,
  },
  Grid: {
    background: {
      backgroundColor: '#1e1e24',
      backgroundImage: 'linear-gradient(#34343f 1px, transparent 1px), linear-gradient(90deg, #34343f 1px, transparent 1px)',
      backgroundSize: '24px 24px',
    },
    ...LIGHT_TEXT,
  },
  Waves: {
    background: {
      backgroundColor: '#0e3b43',
      backgroundImage: 'repeating-radial-gradient(circle at 0% 100%, #0e3b43 0px, #0e3b43 12px, #155e63 12px, #155e63 24px)',
    },
    ...LIGHT_TEXT,
  },
}

/** A Theme other than `current`, picked at random by `random` (a number in [0, 1)), for the editor's randomize button. */
export function pickRandomTheme(current: Theme, random: () => number = Math.random): Theme {
  const others = THEMES.map((theme) => theme.name).filter((name) => name !== current)
  return others[Math.floor(random() * others.length)] ?? others[0]!
}
