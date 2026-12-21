import type { CustomField, EventSection } from '@partiful-clone/shared'
import { Linking, Pressable, Text, View } from 'react-native'
import { CUSTOM_FIELD_ICON_GLYPHS } from './custom-field-icons'
import { eventStyles } from './event-styles'

/**
 * An Event's Custom Fields, each its icon and text, opening its URL when it has one, then its titled
 * Event Sections, in colours that read on the Event's Theme.
 */
export function CustomFieldsAndSections({ customFields, sections, textColor, hintColor }: {
  customFields: Pick<CustomField, 'label' | 'icon' | 'url'>[]
  sections: EventSection[]
  textColor: string
  hintColor: string
}) {
  return (
    <>
      {customFields.map(({ label, icon, url }, index) => {
        const content = (
          <View style={eventStyles.cardRow}>
            <Text style={eventStyles.detail}>{CUSTOM_FIELD_ICON_GLYPHS[icon]}</Text>
            <Text style={[eventStyles.detail, eventStyles.rowItem, { color: textColor }, url !== null && eventStyles.customFieldLink]}>{label}</Text>
          </View>
        )
        return url === null
          ? <View key={index} testID={`event-page-custom-field-${index}`}>{content}</View>
          : (
            <Pressable
              key={index} testID={`event-page-custom-field-${index}`} accessibilityRole="link" accessibilityHint={url}
              onPress={() => void Linking.openURL(url)}
            >
              {content}
            </Pressable>
          )
      })}
      {sections.map(({ title, body }, index) => (
        <View key={index} testID={`event-page-section-${index}`} style={eventStyles.eventSection}>
          <Text style={[eventStyles.cardTitle, { color: textColor }]}>{title}</Text>
          {body !== '' && <Text style={[eventStyles.description, { color: hintColor }]}>{body}</Text>}
        </View>
      ))}
    </>
  )
}
