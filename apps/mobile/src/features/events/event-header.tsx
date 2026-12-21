import type { CustomField, EventSection, Theme, TitleFont } from '@partiful-clone/shared'
import { Text } from 'react-native'
import { CustomFieldsAndSections } from './custom-fields-display'
import { eventStyles } from './event-styles'
import { THEME_LOOKS } from './themes'
import { titleFontFamily } from './title-fonts'

/**
 * The Event page's details: its title in its Title Font, then its time, location, Host,
 * description, Custom Fields and Event Sections, in colours that read on its Theme. The editor's live preview draws the same details.
 */
export function EventHeader({ title, titleFont, theme, time, locationText, hostLine, onHostPress, description, customFields, sections }: {
  title: string
  titleFont: TitleFont
  theme: Theme
  time: string
  locationText: string | null
  hostLine: string
  /** Opens the Host's profile; without it the host line is plain text. */
  onHostPress?: () => void
  description: string | null
  customFields: Pick<CustomField, 'label' | 'icon' | 'url'>[]
  sections: EventSection[]
}) {
  const { textColor, hintColor } = THEME_LOOKS[theme]
  return (
    <>
      <Text testID="event-page-title" style={[eventStyles.title, { fontFamily: titleFontFamily(titleFont), color: textColor }]}>{title}</Text>
      <Text testID="event-page-time" style={[eventStyles.detail, { color: textColor }]}>{time}</Text>
      {locationText !== null && <Text testID="event-page-location" style={[eventStyles.detail, { color: textColor }]}>{locationText}</Text>}
      <Text testID="event-page-host" accessibilityRole={onHostPress === undefined ? undefined : 'link'} onPress={onHostPress} style={[eventStyles.hint, { color: hintColor }]}>
        {hostLine}
      </Text>
      {description !== null && <Text testID="event-page-description" style={[eventStyles.description, { color: textColor }]}>{description}</Text>}
      <CustomFieldsAndSections customFields={customFields} sections={sections} textColor={textColor} hintColor={hintColor} />
    </>
  )
}
