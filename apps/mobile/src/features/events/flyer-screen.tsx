import { formatEventTime, type EventPage } from '@partiful-clone/shared'
import { Asset, requestPermissionsAsync } from 'expo-media-library'
import { useLocalSearchParams } from 'expo-router'
import * as Sharing from 'expo-sharing'
import { useMemo, useRef, useState, type ComponentRef, type RefObject } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { captureRef } from 'react-native-view-shot'
import { CoverImage } from '@/features/covers/cover-image'
import { eventStyles } from './event-styles'
import { flyerQrCode } from './flyer'
import { ThemeBackground } from './theme-background'
import { THEME_LOOKS } from './themes'
import { titleFontFamily } from './title-fonts'
import { useEvent } from './use-event'

/** The pixels each QR code module takes on the Flyer. */
const QR_MODULE_SIZE = 4

/**
 * The Flyer of an Event, opened from the More menu: its Cover, title, date and a QR code of its Event Link, drawn on
 * its Theme. Share hands the Flyer image to the share sheet; Save to Photos adds it to the device's photo library.
 */
export function FlyerScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { event, message } = useEvent(id)
  const flyerRef = useRef<ComponentRef<typeof View>>(null)
  const [isBusy, setIsBusy] = useState(false)

  async function withFlyerImage(handOver: (uri: string) => Promise<void>, failure: string) {
    setIsBusy(true)
    try {
      await handOver(await captureRef(flyerRef, { format: 'png', result: 'tmpfile' }))
    } catch {
      Alert.alert(failure, 'Try again.')
    } finally {
      setIsBusy(false)
    }
  }

  function shareFlyer() {
    void withFlyerImage(async (uri) => {
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: event?.title, UTI: 'public.png' })
    }, 'Couldn\'t share the Flyer')
  }

  function saveFlyer() {
    void withFlyerImage(async (uri) => {
      const { granted } = await requestPermissionsAsync(true)
      if (!granted) return Alert.alert('Photos access is off', 'Allow access to your photos in Settings to save the Flyer.')
      await Asset.create(uri)
      Alert.alert('Flyer saved', 'It\'s in your photos.')
    }, 'Couldn\'t save the Flyer')
  }

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="flyer-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  return (
    <ScrollView testID="flyer-screen" contentContainerStyle={eventStyles.scroll}>
      <Flyer ref={flyerRef} event={event} />
      <View style={eventStyles.row}>
        <Pressable testID="flyer-save" accessibilityRole="button" disabled={isBusy} style={[eventStyles.secondaryButton, eventStyles.shareButton]} onPress={saveFlyer}>
          <Text style={eventStyles.secondaryButtonText}>Save to Photos</Text>
        </Pressable>
        <Pressable testID="flyer-share" accessibilityRole="button" disabled={isBusy} style={[eventStyles.primaryButton, eventStyles.shareButton]} onPress={shareFlyer}>
          <Text style={eventStyles.primaryButtonText}>Share</Text>
        </Pressable>
      </View>
    </ScrollView>
  )
}

/** The Flyer itself, the view react-native-view-shot renders to an image. */
function Flyer({ ref, event }: { ref: RefObject<ComponentRef<typeof View> | null>, event: EventPage }) {
  const { textColor } = THEME_LOOKS[event.theme]
  return (
    <View ref={ref} testID="flyer" collapsable={false}>
      <ThemeBackground theme={event.theme} style={styles.flyer}>
        <CoverImage testID="flyer-cover" cover={event.cover} />
        <Text testID="flyer-title" style={[styles.title, { fontFamily: titleFontFamily(event.titleFont), color: textColor }]}>{event.title}</Text>
        <Text testID="flyer-date" style={[styles.date, { color: textColor }]}>{formatEventTime(event)}</Text>
        <FlyerQrCode eventId={event.id} />
      </ThemeBackground>
    </View>
  )
}

/** The QR code of the Event Link, drawn module by module on a white quiet zone so any camera can scan it. */
function FlyerQrCode({ eventId }: { eventId: string }) {
  const modules = useMemo(() => flyerQrCode(eventId), [eventId])
  return (
    <View testID="flyer-qr-code" style={styles.qrQuietZone}>
      {modules.map((row, y) => (
        <View key={y} style={styles.qrRow}>
          {row.map((isDark, x) => <View key={x} style={[styles.qrModule, isDark && styles.qrModuleDark]} />)}
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  flyer: { padding: 20, borderRadius: 16, gap: 12, alignItems: 'center' },
  title: { fontSize: 32, textAlign: 'center' },
  date: { fontSize: 16, textAlign: 'center' },
  qrQuietZone: { padding: QR_MODULE_SIZE * 4, backgroundColor: '#fff', borderRadius: 8 },
  qrRow: { flexDirection: 'row' },
  qrModule: { width: QR_MODULE_SIZE, height: QR_MODULE_SIZE },
  qrModuleDark: { backgroundColor: '#000' },
})
