import { MAX_CONTACT_PHONE_NUMBERS, type ContactMatch, type InvitePicker, type Mutual } from '@partiful-clone/shared'
import * as Contacts from 'expo-contacts/legacy'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { contactsPhoneNumbers } from './contacts-phone-numbers'
import { fetchInvitePicker, inviteMutuals, matchContacts } from './event-api'
import { shareEvent } from './event-share-buttons'
import { eventStyles } from './event-styles'
import { useEvent } from './use-event'

/**
 * Contact Matching, if the User granted the contacts permission: their device contacts' phone numbers go to the API,
 * which keeps the matched Users as their Contact Matches. Without the permission, their earlier Contact Matches are
 * dropped. Gives whether the permission is granted.
 */
async function matchDeviceContacts(authorizedFetch: typeof fetch): Promise<boolean> {
  if (!(await Contacts.getPermissionsAsync()).granted) {
    await matchContacts(API_URL, [], authorizedFetch)
    return false
  }
  const { data } = await Contacts.getContactsAsync({ fields: [Contacts.Fields.PhoneNumbers] })
  await matchContacts(API_URL, contactsPhoneNumbers(data).slice(0, MAX_CONTACT_PHONE_NUMBERS), authorizedFetch)
  return true
}

/**
 * The Invite Picker: the viewer's Mutuals and Contact Matches who are not yet the Event's Host, a Cohost or a Guest,
 * each invited with one tap (they become Invited and get a Notification), and the share sheet for everyone else.
 */
export function InviteScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const { event } = useEvent(id)
  const [invitePicker, setInvitePicker] = useState<InvitePicker>()
  const [invitedNames, setInvitedNames] = useState<string[]>([])
  const [message, setMessage] = useState<string>()
  const [hasContactsPermission, setHasContactsPermission] = useState(false)

  useFocusEffect(useCallback(() => {
    let isFocused = true
    matchDeviceContacts(authorizedFetch).catch(() => false)
      .then((isGranted) => {
        if (isFocused) setHasContactsPermission(isGranted)
        return fetchInvitePicker(API_URL, id, authorizedFetch)
      })
      .then((result) => {
        if (!isFocused) return
        if (result.isOk) setInvitePicker(result.invitePicker)
        else setMessage(result.message)
      })
    return () => { isFocused = false }
  }, [id, authorizedFetch]))

  async function invite(user: Mutual | ContactMatch) {
    const result = await inviteMutuals(API_URL, id, [user.id], authorizedFetch)
    if (result.isOk) {
      setInvitePicker(result.invitePicker)
      setInvitedNames((names) => [...names, user.displayName])
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  if (invitePicker === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="invite-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      {event !== undefined && (
        <Pressable testID="invite-share" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={() => shareEvent(event)}>
          <Text style={eventStyles.secondaryButtonText}>Share</Text>
        </Pressable>
      )}

      <Text style={eventStyles.label}>Mutuals</Text>
      {invitePicker.mutuals.length === 0 && <Text testID="invite-no-mutuals" style={eventStyles.hint}>No Mutuals left to invite. Mutuals are Users who were Going to the same Events as you.</Text>}
      {invitePicker.mutuals.map((mutual) => (
        <View key={mutual.id} style={[eventStyles.cardRow, eventStyles.menuRow]}>
          <Text testID={`invite-mutual-${mutual.id}`} style={[eventStyles.menuRowText, eventStyles.rowItem]}>{mutual.displayName}</Text>
          <Pressable testID={`invite-add-${mutual.id}`} accessibilityRole="button" onPress={() => invite(mutual)}>
            <Text style={eventStyles.detail}>Invite</Text>
          </Pressable>
        </View>
      ))}

      <Text style={eventStyles.label}>From your contacts</Text>
      {invitePicker.contactMatches.length === 0 && (
        <Text testID="invite-no-contact-matches" style={eventStyles.hint}>
          {hasContactsPermission ? 'None of your contacts left to invite are Users.' : 'Allow contacts access in Settings to find the Users among your contacts.'}
        </Text>
      )}
      {invitePicker.contactMatches.map((contactMatch) => (
        <View key={contactMatch.id} style={[eventStyles.cardRow, eventStyles.menuRow]}>
          <Text testID={`invite-contact-match-${contactMatch.id}`} style={[eventStyles.menuRowText, eventStyles.rowItem]}>{contactMatch.displayName}</Text>
          <Pressable testID={`invite-add-${contactMatch.id}`} accessibilityRole="button" onPress={() => invite(contactMatch)}>
            <Text style={eventStyles.detail}>Invite</Text>
          </Pressable>
        </View>
      ))}

      {invitedNames.length > 0 && <Text testID="invite-invited" style={eventStyles.hint}>Invited: {invitedNames.join(', ')}</Text>}
      {message !== undefined && <Text testID="invite-message" style={eventStyles.error}>{message}</Text>}
    </ScrollView>
  )
}
