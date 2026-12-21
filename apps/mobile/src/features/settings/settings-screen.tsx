import { router, type Href } from 'expo-router'
import { Pressable, ScrollView, Text } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { settingsStyles } from './settings-styles'

const ENTRIES: { label: string, href: Href, testID: string }[] = [
  { label: 'Calendar Sync', href: '/settings/calendar-sync', testID: 'settings-calendar-sync' },
  { label: 'Block List', href: '/settings/block-list', testID: 'settings-block-list' },
  { label: 'Opt-Out List', href: '/settings/opt-out-list', testID: 'settings-opt-out-list' },
  { label: 'Accessibility', href: '/settings/accessibility', testID: 'settings-accessibility' },
  { label: 'Language', href: '/settings/language', testID: 'settings-language' },
  { label: 'App Icon', href: '/settings/app-icon', testID: 'settings-app-icon' },
  { label: 'Help', href: '/settings/help', testID: 'settings-help' },
  { label: 'About', href: '/settings/about', testID: 'settings-about' },
]

/** Settings, opened from the Profile tab's gear: Calendar Sync, Block List, Opt-Out List, the Device Settings, Help, About and Log out. */
export function SettingsScreen() {
  const { logOut } = useSession()
  return (
    <ScrollView contentContainerStyle={settingsStyles.screen}>
      {ENTRIES.map(({ label, href, testID }) => (
        <Pressable key={testID} testID={testID} accessibilityRole="button" style={settingsStyles.row} onPress={() => router.push(href)}>
          <Text style={settingsStyles.rowText}>{label}</Text>
          <Text style={settingsStyles.chevron}>›</Text>
        </Pressable>
      ))}
      <Pressable testID="log-out" accessibilityRole="button" style={settingsStyles.row} onPress={logOut}>
        <Text style={settingsStyles.logOut}>Log out</Text>
      </Pressable>
    </ScrollView>
  )
}
