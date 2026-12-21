import { EFFECTS, THEMES, type Effect, type Theme } from '@partiful-clone/shared'
import { Pressable, Text, View } from 'react-native'
import { eventStyles } from './event-styles'
import { pickRandomTheme, THEME_LOOKS } from './themes'

/** The Theme swatches with a randomize button, as the Event and Card editors show them. `testIDPrefix` names their test ids, e.g. `event`. */
export function ThemePicker({ theme, testIDPrefix, onPick }: { theme: Theme, testIDPrefix: string, onPick: (theme: Theme) => void }) {
  return (
    <>
      <View style={eventStyles.row}>
        <Text style={[eventStyles.label, eventStyles.rowItem]}>Theme: {theme}</Text>
        <Pressable testID={`${testIDPrefix}-theme-randomize`} accessibilityRole="button" onPress={() => onPick(pickRandomTheme(theme))}>
          <Text style={eventStyles.hint}>🎲 Randomize</Text>
        </Pressable>
      </View>
      <View style={eventStyles.chips}>
        {THEMES.map(({ name }) => (
          <Pressable
            key={name} testID={`${testIDPrefix}-theme-${name}`} accessibilityRole="button" accessibilityLabel={name}
            accessibilityState={{ selected: theme === name }} onPress={() => onPick(name)}
            style={[eventStyles.swatch, THEME_LOOKS[name].background, theme === name && eventStyles.swatchSelected]}
          />
        ))}
      </View>
    </>
  )
}

/** The Effect options, as the Event and Card editors show them. `testIDPrefix` names their test ids, e.g. `event`. */
export function EffectPicker({ effect, testIDPrefix, onPick }: { effect: Effect, testIDPrefix: string, onPick: (effect: Effect) => void }) {
  return (
    <>
      <Text style={eventStyles.label}>Effect</Text>
      <View style={eventStyles.chips}>
        {EFFECTS.map((each) => (
          <OptionButton key={each} testID={`${testIDPrefix}-effect-${each}`} label={each} isSelected={effect === each} onPress={() => onPick(each)} />
        ))}
      </View>
    </>
  )
}

/** One selectable option of a picker, e.g. an Effect or a Title Font. */
export function OptionButton({ label, testID, isSelected, fontFamily, onPress }: {
  label: string
  testID: string
  isSelected: boolean
  fontFamily?: string
  onPress: () => void
}) {
  return (
    <Pressable
      testID={testID} accessibilityRole="button" accessibilityState={{ selected: isSelected }}
      style={[eventStyles.tab, isSelected && eventStyles.tabSelected]} onPress={onPress}
    >
      <Text style={[eventStyles.tabText, isSelected && eventStyles.tabTextSelected, fontFamily !== undefined && { fontFamily }]}>{label}</Text>
    </Pressable>
  )
}
