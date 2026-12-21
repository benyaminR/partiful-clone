import { Pressable, ScrollView, Switch, Text, View } from 'react-native'
import { APP_ICONS, LANGUAGES, type DeviceSettings } from './device-settings'
import { settingsStyles } from './settings-styles'
import { useDeviceSettings } from './use-device-settings'

/** Settings → Accessibility: Reduce Motion and Larger Text, kept on the device. They change nothing yet. */
export function AccessibilityScreen() {
  const { settings, isLoaded, change } = useDeviceSettings()
  return (
    <ScrollView contentContainerStyle={settingsStyles.screen}>
      <Toggle label="Reduce Motion" testID="accessibility-reduce-motion" value={settings.reducesMotion} isLoaded={isLoaded} onChange={(reducesMotion) => change({ reducesMotion })} />
      <Toggle label="Larger Text" testID="accessibility-larger-text" value={settings.usesLargerText} isLoaded={isLoaded} onChange={(usesLargerText) => change({ usesLargerText })} />
    </ScrollView>
  )
}

/** Settings → Language: the app's Language, kept on the device. It changes nothing yet. */
export function LanguageScreen() {
  const { settings, change } = useDeviceSettings()
  return <PickOne values={LANGUAGES} picked={settings.language} testIDPrefix="language" onPick={(language) => change({ language })} />
}

/** Settings → App Icon: the app's icon, kept on the device. It changes nothing yet. */
export function AppIconScreen() {
  const { settings, change } = useDeviceSettings()
  return <PickOne values={APP_ICONS} picked={settings.appIcon} testIDPrefix="app-icon" onPick={(appIcon) => change({ appIcon })} />
}

function Toggle({ label, testID, value, isLoaded, onChange }: {
  label: string, testID: string, value: boolean, isLoaded: boolean, onChange: (value: boolean) => void
}) {
  return (
    <View style={settingsStyles.row}>
      <Text style={settingsStyles.rowText}>{label}</Text>
      <Switch testID={testID} value={value} disabled={!isLoaded} onValueChange={onChange} />
    </View>
  )
}

/** One row per value, the picked one ticked. */
function PickOne<Value extends DeviceSettings['language'] | DeviceSettings['appIcon']>({ values, picked, testIDPrefix, onPick }: {
  values: readonly Value[], picked: Value, testIDPrefix: string, onPick: (value: Value) => void
}) {
  return (
    <ScrollView contentContainerStyle={settingsStyles.screen}>
      {values.map((value) => (
        <Pressable
          key={value} testID={`${testIDPrefix}-${value.toLowerCase()}`} accessibilityRole="radio" accessibilityState={{ checked: value === picked }}
          style={settingsStyles.row} onPress={() => onPick(value)}
        >
          <Text style={settingsStyles.rowText}>{value}</Text>
          {value === picked && <Text style={settingsStyles.check}>✓</Text>}
        </Pressable>
      ))}
    </ScrollView>
  )
}
