import { ScrollView, Text } from 'react-native'
import { settingsStyles } from './settings-styles'

/** Settings → Help. */
export function HelpScreen() {
  return (
    <ScrollView contentContainerStyle={settingsStyles.screen}>
      <Text style={settingsStyles.hint}>Questions about an Event? Ask its Host in the Activity Feed. Hosts and Cohosts find Help/Support in its Event Settings menu.</Text>
    </ScrollView>
  )
}

/** Settings → About. */
export function AboutScreen() {
  return (
    <ScrollView contentContainerStyle={settingsStyles.screen}>
      <Text style={settingsStyles.rowText}>Partiful clone</Text>
      <Text style={settingsStyles.hint}>Version 1.0</Text>
    </ScrollView>
  )
}
