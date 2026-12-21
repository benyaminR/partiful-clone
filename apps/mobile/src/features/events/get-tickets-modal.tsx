import { formatTicketPrice, type EventPage, type TicketCheckoutRequest } from '@partiful-clone/shared'
import { useState } from 'react'
import { Modal, Pressable, ScrollView, Text, View } from 'react-native'
import { eventStyles } from './event-styles'
import { maxTicketsToBuy, stepTicketQuantity } from './get-tickets'
import { Stepper } from './stepper'

/**
 * The Get tickets modal of a ticketed Event: pick a Ticket Tier and how many Tickets, then the mock checkout, which
 * always succeeds (ADR-0003) and makes the buyer Going. Sold-out Ticket Tiers can't be picked.
 */
export function GetTicketsModal({ event, isVisible, isBuying, message, onClose, onBuy }: {
  event: EventPage
  isVisible: boolean
  isBuying: boolean
  message: string | undefined
  onClose: () => void
  onBuy: (request: TicketCheckoutRequest) => void
}) {
  const [ticketTierId, setTicketTierId] = useState(() => event.ticketTiers.find((tier) => tier.ticketsLeft > 0)?.id)
  const [quantity, setQuantity] = useState(1)
  const tier = event.ticketTiers.find(({ id }) => id === ticketTierId)
  const shownQuantity = tier === undefined ? 0 : stepTicketQuantity(quantity, 0, tier)

  return (
    <Modal visible={isVisible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={eventStyles.sheetBackdrop}>
        <View testID="get-tickets-modal" style={eventStyles.sheet}>
          <View style={eventStyles.headerRow}>
            <Text style={eventStyles.cardTitle}>Get tickets</Text>
            <Pressable testID="get-tickets-close" accessibilityRole="button" onPress={onClose}><Text style={eventStyles.textButton}>Close</Text></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 8 }}>
            {event.ticketTiers.map((option, index) => {
              const isSoldOut = option.ticketsLeft === 0
              const isSelected = option.id === ticketTierId
              return (
                <Pressable
                  key={option.id} testID={`get-tickets-tier-${index}`} accessibilityRole="button"
                  accessibilityState={{ selected: isSelected, disabled: isSoldOut }} disabled={isSoldOut}
                  style={[eventStyles.card, isSelected && { borderColor: '#111' }, isSoldOut && eventStyles.disabled]}
                  onPress={() => setTicketTierId(option.id)}
                >
                  <View style={eventStyles.headerRow}>
                    <Text style={eventStyles.detail}>{option.name}</Text>
                    <Text style={eventStyles.detail}>{formatTicketPrice(option.priceCents, option.currency)}</Text>
                  </View>
                  <Text style={eventStyles.hint}>{isSoldOut ? 'Sold out' : `${option.ticketsLeft} left`}</Text>
                </Pressable>
              )
            })}
          </ScrollView>
          {tier !== undefined && (
            <>
              <Stepper
                testID="get-tickets-quantity" label="Tickets" count={shownQuantity}
                canDecrease={shownQuantity > 1} canIncrease={shownQuantity < maxTicketsToBuy(tier)}
                onStep={(step) => setQuantity((current) => stepTicketQuantity(current, step, tier))}
              />
              <Text testID="get-tickets-total" style={eventStyles.detail}>Total: {formatTicketPrice(tier.priceCents * shownQuantity, tier.currency)}</Text>
            </>
          )}
          <Text style={eventStyles.hint}>Mock checkout: no money changes hands. Your Tickets make you Going.</Text>
          {message !== undefined && <Text testID="get-tickets-message" style={eventStyles.error}>{message}</Text>}
          <Pressable
            testID="get-tickets-buy" accessibilityRole="button" disabled={tier === undefined || isBuying}
            style={[eventStyles.primaryButton, (tier === undefined || isBuying) && eventStyles.disabled]}
            onPress={() => tier !== undefined && onBuy({ ticketTierId: tier.id, quantity: shownQuantity })}
          >
            <Text style={eventStyles.primaryButtonText}>{tier === undefined ? 'Sold out' : 'Buy'}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  )
}
