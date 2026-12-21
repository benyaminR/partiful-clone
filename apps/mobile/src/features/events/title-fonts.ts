import { Anton_400Regular } from '@expo-google-fonts/anton'
import { Bungee_400Regular } from '@expo-google-fonts/bungee'
import { Caveat_700Bold } from '@expo-google-fonts/caveat'
import { GreatVibes_400Regular } from '@expo-google-fonts/great-vibes'
import { LibreBaskerville_400Regular } from '@expo-google-fonts/libre-baskerville'
import { Orbitron_700Bold } from '@expo-google-fonts/orbitron'
import { PlayfairDisplay_700Bold } from '@expo-google-fonts/playfair-display'
import { Shrikhand_400Regular } from '@expo-google-fonts/shrikhand'
import type { TitleFont } from '@partiful-clone/shared'
import { useFonts } from 'expo-font'

/** The Google Font each Title Font is set in. */
const TITLE_FONT_FILES: Record<TitleFont, number> = {
  Classic: PlayfairDisplay_700Bold,
  Eclectic: Shrikhand_400Regular,
  Fancy: GreatVibes_400Regular,
  Digital: Orbitron_700Bold,
  Literary: LibreBaskerville_400Regular,
  Retro: Bungee_400Regular,
  Handwritten: Caveat_700Bold,
  Bold: Anton_400Regular,
}

/** The `fontFamily` an Event title in `titleFont` is drawn with, once `useTitleFonts` has loaded it. */
export const titleFontFamily = (titleFont: TitleFont) => `TitleFont-${titleFont}`

const fontFamilies = Object.fromEntries(
  Object.entries(TITLE_FONT_FILES).map(([titleFont, file]) => [titleFontFamily(titleFont as TitleFont), file]),
)

/** Loads every Title Font with expo-font. True once they are loaded, or once loading failed and titles fall back to the system font. */
export function useTitleFonts(): boolean {
  const [isLoaded, error] = useFonts(fontFamilies)
  return isLoaded || error !== null
}
