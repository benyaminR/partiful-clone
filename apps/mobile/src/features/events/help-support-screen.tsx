import { ScrollView, Text } from 'react-native'
import { eventStyles } from './event-styles'

/** Help/Support in the Event Settings menu: static guidance for Hosts. */
export function HelpSupportScreen() {
  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      <Text testID="help-support-title" style={eventStyles.cardTitle}>Hosting an Event</Text>
      <Text style={eventStyles.description}>
        Use Edit on the Host Action Bar to change your Event's title, date and time, location or description.
      </Text>
      <Text style={eventStyles.description}>
        Use Invite to share your Event's link through Messages, WhatsApp, Email or any app on your phone. Everyone who opens it signs in before they RSVP.
      </Text>
      <Text style={eventStyles.description}>
        Your Event stays a Draft, visible only to you and your Cohosts, until you Publish it.
      </Text>
    </ScrollView>
  )
}
