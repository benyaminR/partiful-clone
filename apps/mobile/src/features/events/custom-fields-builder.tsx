import { CUSTOM_FIELD_ICONS, QUICK_CHIPS, type CustomFieldIcon } from '@partiful-clone/shared'
import { useState } from 'react'
import { Modal, Pressable, Text, TextInput, View } from 'react-native'
import { CUSTOM_FIELD_ICON_GLYPHS } from './custom-field-icons'
import { addQuickChip, moveItem, type CustomFieldInput, type EventSectionInput } from './custom-fields-input'
import { eventStyles } from './event-styles'

/** The editor's Quick Chips, which each add a preset Custom Field, and a row per Custom Field: its icon, text and optional URL. */
export function CustomFieldsBuilder({ customFields, onChange }: {
  customFields: CustomFieldInput[]
  onChange: (customFields: CustomFieldInput[]) => void
}) {
  const [pickingIconFor, setPickingIconFor] = useState<number>()
  const change = (index: number, changed: Partial<CustomFieldInput>) =>
    onChange(customFields.map((customField, each) => (each === index ? { ...customField, ...changed } : customField)))

  return (
    <>
      <View style={eventStyles.chips}>
        {QUICK_CHIPS.map((quickChip) => (
          <Pressable
            key={quickChip.label} testID={`event-quick-chip-${quickChip.icon}`} accessibilityRole="button" style={eventStyles.tab}
            onPress={() => onChange(addQuickChip(customFields, quickChip))}
          >
            <Text style={eventStyles.tabText}>+ {quickChip.label}</Text>
          </Pressable>
        ))}
        <Pressable
          testID="event-new-custom-field" accessibilityRole="button" style={eventStyles.tab}
          onPress={() => onChange([...customFields, { label: '', icon: 'star', url: '' }])}
        >
          <Text style={eventStyles.tabText}>+ Custom field</Text>
        </Pressable>
      </View>

      {customFields.map((customField, index) => (
        <View key={index} testID={`event-custom-field-${index}`} style={eventStyles.builderRow}>
          <View style={eventStyles.cardRow}>
            <Pressable
              testID={`event-custom-field-${index}-icon`} accessibilityRole="button" accessibilityLabel={`Icon: ${customField.icon}`}
              style={eventStyles.iconButton} onPress={() => setPickingIconFor(index)}
            >
              <Text style={eventStyles.iconGlyph}>{CUSTOM_FIELD_ICON_GLYPHS[customField.icon]}</Text>
            </Pressable>
            <TextInput
              testID={`event-custom-field-${index}-label`} style={[eventStyles.input, eventStyles.rowItem]} placeholder="Text"
              value={customField.label} onChangeText={(label) => change(index, { label })}
            />
          </View>
          <TextInput
            testID={`event-custom-field-${index}-url`} style={eventStyles.input} placeholder="Link (optional)" value={customField.url}
            onChangeText={(url) => change(index, { url })} autoCapitalize="none" autoCorrect={false} keyboardType="url"
          />
          <ReorderButtons
            testID={`event-custom-field-${index}`} index={index} count={customFields.length}
            onMove={(offset) => onChange(moveItem(customFields, index, offset))}
            onRemove={() => onChange(customFields.filter((_, each) => each !== index))}
          />
        </View>
      ))}

      <IconPicker
        isVisible={pickingIconFor !== undefined} onClose={() => setPickingIconFor(undefined)}
        selected={pickingIconFor === undefined ? undefined : customFields[pickingIconFor]?.icon}
        onPick={(icon) => {
          if (pickingIconFor !== undefined) change(pickingIconFor, { icon })
          setPickingIconFor(undefined)
        }}
      />
    </>
  )
}

/** A row per Event Section, each a title and its text, and + New section, which adds one. */
export function EventSectionsBuilder({ sections, onChange }: {
  sections: EventSectionInput[]
  onChange: (sections: EventSectionInput[]) => void
}) {
  const change = (index: number, changed: Partial<EventSectionInput>) =>
    onChange(sections.map((section, each) => (each === index ? { ...section, ...changed } : section)))

  return (
    <>
      {sections.map((section, index) => (
        <View key={index} testID={`event-section-${index}`} style={eventStyles.builderRow}>
          <TextInput
            testID={`event-section-${index}-title`} style={eventStyles.input} placeholder="Section title" value={section.title}
            onChangeText={(title) => change(index, { title })}
          />
          <TextInput
            testID={`event-section-${index}-body`} style={[eventStyles.input, eventStyles.multiline]} placeholder="What goes in this section?"
            multiline value={section.body} onChangeText={(body) => change(index, { body })}
          />
          <ReorderButtons
            testID={`event-section-${index}`} index={index} count={sections.length}
            onMove={(offset) => onChange(moveItem(sections, index, offset))}
            onRemove={() => onChange(sections.filter((_, each) => each !== index))}
          />
        </View>
      ))}
      <Pressable
        testID="event-new-section" accessibilityRole="button" style={eventStyles.secondaryButton}
        onPress={() => onChange([...sections, { title: '', body: '' }])}
      >
        <Text style={eventStyles.secondaryButtonText}>+ New section</Text>
      </Pressable>
    </>
  )
}

/** Move up, Move down and Remove for a row of the builder. */
function ReorderButtons({ testID, index, count, onMove, onRemove }: {
  testID: string
  index: number
  count: number
  onMove: (offset: -1 | 1) => void
  onRemove: () => void
}) {
  return (
    <View style={eventStyles.row}>
      <Pressable testID={`${testID}-up`} accessibilityRole="button" disabled={index === 0} onPress={() => onMove(-1)}>
        <Text style={[eventStyles.textButton, index === 0 && eventStyles.disabled]}>↑ Up</Text>
      </Pressable>
      <Pressable testID={`${testID}-down`} accessibilityRole="button" disabled={index === count - 1} onPress={() => onMove(1)}>
        <Text style={[eventStyles.textButton, index === count - 1 && eventStyles.disabled]}>↓ Down</Text>
      </Pressable>
      <View style={eventStyles.rowItem} />
      <Pressable testID={`${testID}-remove`} accessibilityRole="button" onPress={onRemove}>
        <Text style={[eventStyles.textButton, eventStyles.error]}>Remove</Text>
      </Pressable>
    </View>
  )
}

/** The icon picker: every icon a Custom Field can have. */
function IconPicker({ isVisible, selected, onPick, onClose }: {
  isVisible: boolean
  selected: CustomFieldIcon | undefined
  onPick: (icon: CustomFieldIcon) => void
  onClose: () => void
}) {
  return (
    <Modal visible={isVisible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={eventStyles.sheetBackdrop} onPress={onClose}>
        <View testID="icon-picker" style={eventStyles.sheet}>
          <Text style={eventStyles.label}>Pick an icon</Text>
          <View style={eventStyles.chips}>
            {CUSTOM_FIELD_ICONS.map((icon) => (
              <Pressable
                key={icon} testID={`icon-picker-${icon}`} accessibilityRole="button" accessibilityLabel={icon}
                accessibilityState={{ selected: icon === selected }} onPress={() => onPick(icon)}
                style={[eventStyles.iconButton, icon === selected && eventStyles.swatchSelected]}
              >
                <Text style={eventStyles.iconGlyph}>{CUSTOM_FIELD_ICON_GLYPHS[icon]}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </Pressable>
    </Modal>
  )
}
