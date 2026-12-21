import type { EventPage } from '@partiful-clone/shared'
import { Linking, Pressable, Switch, Text, View } from 'react-native'
import { chipInHandleUrl, formatChipInAmount } from './chip-in-handles'
import { CHIP_IN_NOTICE } from './chip-in-notice'
import { eventStyles } from './event-styles'

/**
 * The Event's Chip In on its page: the amount, whether it is Optional or Required, the Host's Chip In Handles (each opens its app)
 * and the notice that nobody verifies it. A Guest gets the "I paid" toggle that sets their Paid Flag.
 */
export function ChipInCard({ event, isSettingPaidFlag, onSetPaidFlag }: {
  event: EventPage
  isSettingPaidFlag: boolean
  onSetPaidFlag: (hasPaid: boolean) => void
}) {
  const { chipIn } = event
  if (chipIn === null) return null
  return (
    <View testID="chip-in-card" style={eventStyles.card}>
      <Text style={eventStyles.cardTitle}>Chip In · {formatChipInAmount(chipIn)}</Text>
      <Text testID="chip-in-requirement" style={eventStyles.hint}>{chipIn.requirement}</Text>
      {chipIn.handles.map((handle) => (
        <Pressable
          key={handle.app} testID={`chip-in-open-${handle.app.toLowerCase().replace(/[^a-z]+/g, '-')}`} accessibilityRole="link"
          style={eventStyles.secondaryButton} onPress={() => void Linking.openURL(chipInHandleUrl(handle, chipIn))}
        >
          <Text style={eventStyles.secondaryButtonText}>{handle.app} · {handle.handle}</Text>
        </Pressable>
      ))}
      <Text style={eventStyles.hint}>{CHIP_IN_NOTICE}</Text>
      {event.viewerGuestStatus !== null && (
        <View style={eventStyles.cardRow}>
          <Text style={[eventStyles.detail, eventStyles.rowItem]}>I paid</Text>
          <Switch testID="chip-in-i-paid" value={event.viewerHasPaid} disabled={isSettingPaidFlag} onValueChange={onSetPaidFlag} />
        </View>
      )}
    </View>
  )
}
