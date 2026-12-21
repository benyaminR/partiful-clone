import * as Clipboard from 'expo-clipboard'
import { useEffect, useState } from 'react'
import { Alert, Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { authStyles } from '@/features/auth/auth-styles'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { calendarSubscriptionUrl, calendarSyncFeedUrl, readCalendarSync, regenerateCalendarSync, type CalendarSyncResult } from './calendar-sync-api'

/**
 * Settings → Calendar Sync: the signed-in User's Calendar Sync Feed URL, the Events they are Going to or Hosting,
 * with Copy link, Subscribe (opens the device's calendar app) and Regenerate URL, which ends the old URL.
 */
export function CalendarSyncScreen() {
  const { signedInFetch } = useSession()
  const [feedUrl, setFeedUrl] = useState<string>()
  const [message, setMessage] = useState<string>()
  const [isCopied, setIsCopied] = useState(false)
  const [isRegenerating, setIsRegenerating] = useState(false)

  function show(result: CalendarSyncResult) {
    if (result.isLoaded) {
      setFeedUrl(calendarSyncFeedUrl(API_URL, result.calendarSync.feedPath))
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  useEffect(() => {
    let isMounted = true
    readCalendarSync(signedInFetch).then((result) => { if (isMounted) show(result) })
    return () => { isMounted = false }
  }, [signedInFetch])

  async function copyLink() {
    if (feedUrl === undefined) return
    await Clipboard.setStringAsync(feedUrl)
    setIsCopied(true)
  }

  async function subscribe() {
    if (feedUrl === undefined) return
    try {
      await Linking.openURL(calendarSubscriptionUrl(feedUrl))
    } catch {
      Alert.alert('Couldn\'t open your calendar app', 'Copy the link and add it in your calendar app instead.')
    }
  }

  async function regenerate() {
    setIsRegenerating(true)
    show(await regenerateCalendarSync(signedInFetch))
    setIsCopied(false)
    setIsRegenerating(false)
  }

  function confirmRegenerate() {
    Alert.alert(
      'Regenerate URL?',
      'Calendars subscribed to the current URL stop updating. Subscribe again with the new one.',
      [{ text: 'Cancel', style: 'cancel' }, { text: 'Regenerate', style: 'destructive', onPress: regenerate }],
    )
  }

  return (
    <View style={styles.screen}>
      <Text style={styles.explanation}>
        Subscribe to this URL in Google Calendar, iCal or Outlook to see the Events you are Going to or Hosting. It updates as your RSVPs change.
      </Text>
      <Text style={styles.explanation}>Keep it private: anyone with the URL sees these Events.</Text>
      {feedUrl !== undefined && <Text testID="calendar-sync-feed-url" selectable style={styles.feedUrl}>{feedUrl}</Text>}
      {message !== undefined && <Text testID="calendar-sync-error" style={authStyles.error}>{message}</Text>}
      <Pressable testID="calendar-sync-subscribe" accessibilityRole="button" disabled={feedUrl === undefined} style={[authStyles.primaryButton, feedUrl === undefined && authStyles.disabled]} onPress={subscribe}>
        <Text style={authStyles.primaryButtonText}>Subscribe</Text>
      </Pressable>
      <Pressable testID="calendar-sync-copy-link" accessibilityRole="button" disabled={feedUrl === undefined} style={[authStyles.secondaryButton, styles.outlined, feedUrl === undefined && authStyles.disabled]} onPress={copyLink}>
        <Text style={authStyles.secondaryButtonText}>{isCopied ? 'Link copied' : 'Copy link'}</Text>
      </Pressable>
      <Pressable testID="calendar-sync-regenerate" accessibilityRole="button" disabled={isRegenerating} style={[authStyles.secondaryButton, isRegenerating && authStyles.disabled]} onPress={confirmRegenerate}>
        <Text style={styles.regenerateText}>Regenerate URL</Text>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, gap: 16, padding: 24, backgroundColor: '#fff' },
  explanation: { fontSize: 15, color: '#555' },
  feedUrl: { fontSize: 14, fontFamily: 'Courier', padding: 12, borderRadius: 12, backgroundColor: '#f2f2f2' },
  outlined: { borderWidth: 1, borderColor: '#111' },
  regenerateText: { color: '#cf222e', fontSize: 16, fontWeight: '600' },
})
