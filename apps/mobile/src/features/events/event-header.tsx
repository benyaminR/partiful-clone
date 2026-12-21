import type { Theme, TitleFont } from '@partiful-clone/shared'
import { Text } from 'react-native'
import { eventStyles } from './event-styles'
import { THEME_LOOKS } from './themes'
import { titleFontFamily } from './title-fonts'

/**
 * The top of the Event page: its title in its Title Font, then its time, location and Host, in
 * colours that read on its Theme. The editor's live preview draws the same header.
 */
export function EventHeader({ title, titleFont, theme, time, locationText, hostLine }: {
  title: string
  titleFont: TitleFont
  theme: Theme
  time: string
  locationText: string | null
  hostLine?: string
}) {
  const { textColor, hintColor } = THEME_LOOKS[theme]
  return (
    <>
      <Text testID="event-page-title" style={[eventStyles.title, { fontFamily: titleFontFamily(titleFont), color: textColor }]}>{title}</Text>
      <Text testID="event-page-time" style={[eventStyles.detail, { color: textColor }]}>{time}</Text>
      {locationText !== null && <Text testID="event-page-location" style={[eventStyles.detail, { color: textColor }]}>{locationText}</Text>}
      {hostLine !== undefined && <Text testID="event-page-host" style={[eventStyles.hint, { color: hintColor }]}>{hostLine}</Text>}
    </>
  )
}
