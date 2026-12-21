import { TICKET_CURRENCIES, type EventPage } from '@partiful-clone/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { saveTicketTiers } from './event-api'
import { eventStyles } from './event-styles'
import { emptyTicketTierInput, readTicketTiersInput, toTicketTiersInput, type TicketTierInput } from './ticket-tiers-input'
import { useEvent } from './use-event'

/** Tickets in the Event Settings menu: the editor of the Event's Ticket Tiers (name, price, currency, quantity). Any Ticket Tier makes the Event ticketed. */
export function TicketsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { event, message } = useEvent(id)

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="tickets-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }
  return <TicketTiersForm event={event} />
}

function TicketTiersForm({ event }: { event: EventPage }) {
  const { authorizedFetch } = useSession()
  const [inputs, setInputs] = useState(() => toTicketTiersInput(event.ticketTiers))
  const [message, setMessage] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  const change = (index: number, changed: Partial<TicketTierInput>) =>
    setInputs((current) => current.map((input, at) => at === index ? { ...input, ...changed } : input))

  async function save() {
    const reading = readTicketTiersInput(inputs)
    if (!reading.isValid) return setMessage(reading.message)

    setIsSaving(true)
    const result = await saveTicketTiers(API_URL, event.id, reading.request, authorizedFetch)
    setIsSaving(false)
    if (result.isOk) router.back()
    else setMessage(result.message)
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll} keyboardShouldPersistTaps="handled">
      <Text style={eventStyles.hint}>Add a Ticket Tier to make this Event ticketed: Guests then Get tickets instead of RSVPing Going. Checkout is a demo and never charges anyone.</Text>
      {inputs.map((input, index) => (
        <View key={input.id ?? `new-${index}`} testID={`ticket-tier-${index}`} style={eventStyles.builderRow}>
          <TextInput
            testID={`ticket-tier-${index}-name`} style={eventStyles.input} placeholder="Ticket Tier name, e.g. General admission"
            value={input.name} onChangeText={(name) => change(index, { name })}
          />
          <View style={eventStyles.row}>
            <TextInput
              testID={`ticket-tier-${index}-price`} style={[eventStyles.input, eventStyles.rowItem]} placeholder="Price, e.g. 25.00" keyboardType="decimal-pad"
              value={input.price} onChangeText={(price) => change(index, { price })}
            />
            <TextInput
              testID={`ticket-tier-${index}-quantity`} style={[eventStyles.input, eventStyles.rowItem]} placeholder="Quantity" keyboardType="number-pad"
              value={input.quantity} onChangeText={(quantity) => change(index, { quantity })}
            />
          </View>
          <View style={eventStyles.chips}>
            {TICKET_CURRENCIES.map((currency) => {
              const isSelected = input.currency === currency
              return (
                <Pressable
                  key={currency} testID={`ticket-tier-${index}-currency-${currency}`} accessibilityRole="button" accessibilityState={{ selected: isSelected }}
                  style={[eventStyles.tab, isSelected && eventStyles.tabSelected]} onPress={() => change(index, { currency })}
                >
                  <Text style={[eventStyles.tabText, isSelected && eventStyles.tabTextSelected]}>{currency}</Text>
                </Pressable>
              )
            })}
          </View>
          <Pressable
            testID={`ticket-tier-${index}-remove`} accessibilityRole="button"
            onPress={() => setInputs((current) => current.filter((_, at) => at !== index))}
          >
            <Text style={[eventStyles.textButton, eventStyles.destructiveText]}>Remove Ticket Tier</Text>
          </Pressable>
        </View>
      ))}
      <Pressable testID="tickets-add-tier" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={() => setInputs((current) => [...current, emptyTicketTierInput()])}>
        <Text style={eventStyles.secondaryButtonText}>+ Ticket Tier</Text>
      </Pressable>

      {message !== undefined && <Text testID="tickets-message" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="tickets-save" accessibilityRole="button" disabled={isSaving}
        style={[eventStyles.primaryButton, isSaving && eventStyles.disabled]} onPress={save}
      >
        <Text style={eventStyles.primaryButtonText}>Save</Text>
      </Pressable>
    </ScrollView>
  )
}
