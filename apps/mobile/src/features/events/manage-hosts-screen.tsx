import type { ManageHosts } from '@partiful-clone/shared'
import * as Clipboard from 'expo-clipboard'
import { useFocusEffect, useLocalSearchParams } from 'expo-router'
import { useCallback, useState } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, Switch, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { addCohost, fetchManageHosts, removeCohost, setCohostLink, type EventApiResult } from './event-api'
import { eventStyles } from './event-styles'

/** Manage Hosts in the Event Settings menu: the Host and Cohosts, adding a Guest as Cohost, Add Cohost Via Link, and removing Cohosts. */
export function ManageHostsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const [manageHosts, setManageHosts] = useState<ManageHosts>()
  const [message, setMessage] = useState<string>()
  const [isCopied, setIsCopied] = useState(false)

  useFocusEffect(useCallback(() => {
    let isFocused = true
    fetchManageHosts(API_URL, id, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) setManageHosts(result.manageHosts)
      else setMessage(result.message)
    })
    return () => { isFocused = false }
  }, [id, authorizedFetch]))

  async function apply(change: Promise<EventApiResult<{ manageHosts: ManageHosts }>>) {
    const result = await change
    if (result.isOk) {
      setManageHosts(result.manageHosts)
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  if (manageHosts === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="manage-hosts-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  async function copyCohostLink(cohostLink: string) {
    await Clipboard.setStringAsync(cohostLink)
    setIsCopied(true)
  }

  async function shareCohostLink(cohostLink: string) {
    try {
      await Share.share({ message: `Cohost this Event with me: ${cohostLink}` })
    } catch {
      Alert.alert('Couldn\'t open the share sheet', 'Try again.')
    }
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      <Text style={eventStyles.label}>Host</Text>
      <View style={eventStyles.menuRow}>
        <Text testID="manage-hosts-host" style={eventStyles.menuRowText}>{manageHosts.host.displayName}</Text>
      </View>

      <Text style={eventStyles.label}>Cohosts</Text>
      {manageHosts.cohosts.length === 0 && <Text style={eventStyles.hint}>No Cohosts yet.</Text>}
      {manageHosts.cohosts.map((cohost) => (
        <View key={cohost.id} style={[eventStyles.cardRow, eventStyles.menuRow]}>
          <Text testID={`manage-hosts-cohost-${cohost.id}`} style={[eventStyles.menuRowText, eventStyles.rowItem]}>{cohost.displayName}</Text>
          <Pressable
            testID={`manage-hosts-remove-${cohost.id}`} accessibilityRole="button"
            onPress={() => apply(removeCohost(API_URL, id, cohost.id, authorizedFetch))}
          >
            <Text style={eventStyles.destructiveText}>Remove</Text>
          </Pressable>
        </View>
      ))}

      <View style={eventStyles.cardRow}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Add Cohost Via Link</Text>
        <Switch
          testID="manage-hosts-cohost-link-toggle" value={manageHosts.cohostLink !== null}
          onValueChange={(isEnabled) => { setIsCopied(false); void apply(setCohostLink(API_URL, id, isEnabled, authorizedFetch)) }}
        />
      </View>
      {manageHosts.cohostLink !== null && (
        <View style={eventStyles.linkBox}>
          <Text style={eventStyles.hint}>Anyone who opens this link becomes a Cohost.</Text>
          <Text testID="manage-hosts-cohost-link" selectable style={eventStyles.detail}>{manageHosts.cohostLink}</Text>
          <View style={eventStyles.row}>
            <Pressable
              testID="manage-hosts-copy-cohost-link" accessibilityRole="button" style={[eventStyles.secondaryButton, eventStyles.shareButton]}
              onPress={() => copyCohostLink(manageHosts.cohostLink!)}
            >
              <Text style={eventStyles.secondaryButtonText}>{isCopied ? 'Link copied' : 'Copy link'}</Text>
            </Pressable>
            <Pressable
              testID="manage-hosts-share-cohost-link" accessibilityRole="button" style={[eventStyles.primaryButton, eventStyles.shareButton]}
              onPress={() => shareCohostLink(manageHosts.cohostLink!)}
            >
              <Text style={eventStyles.primaryButtonText}>Share</Text>
            </Pressable>
          </View>
        </View>
      )}

      <Text style={eventStyles.label}>Add a Guest as Cohost</Text>
      {manageHosts.guests.length === 0 && <Text style={eventStyles.hint}>Guests appear here once they RSVP.</Text>}
      {manageHosts.guests.map((guest) => (
        <View key={guest.id} style={[eventStyles.cardRow, eventStyles.menuRow]}>
          <Text style={[eventStyles.menuRowText, eventStyles.rowItem]}>{guest.displayName}</Text>
          <Pressable
            testID={`manage-hosts-add-${guest.id}`} accessibilityRole="button"
            onPress={() => apply(addCohost(API_URL, id, guest.id, authorizedFetch))}
          >
            <Text style={eventStyles.detail}>Make Cohost</Text>
          </Pressable>
        </View>
      ))}

      {message !== undefined && <Text testID="manage-hosts-message" style={eventStyles.error}>{message}</Text>}
    </ScrollView>
  )
}
