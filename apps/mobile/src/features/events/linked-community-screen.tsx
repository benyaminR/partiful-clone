import type { EventPage } from '@partiful-clone/shared'
import { useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { linkableCommunities } from '@/features/communities/linkable-communities'
import { useMyCommunities } from '@/features/communities/use-my-communities'
import { API_URL } from '@/features/health/api-url'
import { saveLinkedCommunity } from './event-api'
import { eventStyles } from './event-styles'
import { useEvent } from './use-event'

/**
 * Community in the Event Settings menu: links the Event to one Community the viewer owns or is an Admin of, so its
 * Community Members see it in the Events tab and RSVP without a separate invite, or unlinks it. Its Visibility stays as it is.
 */
export function LinkedCommunityScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { event, message } = useEvent(id)

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="linked-community-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }
  return <LinkedCommunityForm initialEvent={event} />
}

function LinkedCommunityForm({ initialEvent }: { initialEvent: EventPage }) {
  const { authorizedFetch } = useSession()
  const myCommunities = useMyCommunities()
  const [event, setEvent] = useState(initialEvent)
  const [message, setMessage] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  async function link(communityId: string | null) {
    setIsSaving(true)
    const result = await saveLinkedCommunity(API_URL, event.id, communityId, authorizedFetch)
    setIsSaving(false)
    if (result.isOk) {
      setEvent(result.event)
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  const communities = myCommunities === undefined ? undefined : linkableCommunities(myCommunities)
  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      <Text style={eventStyles.label}>Linked to</Text>
      <Text testID="linked-community-name" style={eventStyles.detail}>{event.linkedCommunity?.name ?? 'No Community'}</Text>
      <Text style={eventStyles.hint}>
        Community Members see a Linked Event in the Community's Events tab and can RSVP without a separate invite. Linking doesn't change its Visibility.
      </Text>

      <Text style={eventStyles.label}>Your Communities</Text>
      {communities === undefined && <ActivityIndicator />}
      {communities?.length === 0 && (
        <Text testID="linked-community-none" style={eventStyles.hint}>Only a Community's Owner and Admins can link Events to it.</Text>
      )}
      {communities?.map((community) => {
        const isLinked = event.linkedCommunity?.id === community.id
        return (
          <Pressable
            key={community.id} testID={`linked-community-${community.id}`} accessibilityRole="button" accessibilityState={{ selected: isLinked, disabled: isSaving }}
            disabled={isSaving || isLinked} style={eventStyles.menuRow} onPress={() => link(community.id)}
          >
            <Text style={[eventStyles.menuRowText, isLinked && eventStyles.unreadText]}>{isLinked ? `✓ ${community.name}` : community.name}</Text>
          </Pressable>
        )
      })}

      {message !== undefined && <Text testID="linked-community-message" style={eventStyles.error}>{message}</Text>}
      {event.linkedCommunity !== null && (
        <Pressable
          testID="linked-community-unlink" accessibilityRole="button" disabled={isSaving}
          style={[eventStyles.secondaryButton, isSaving && eventStyles.disabled]} onPress={() => link(null)}
        >
          <Text style={eventStyles.secondaryButtonText}>Unlink</Text>
        </Pressable>
      )}
    </ScrollView>
  )
}
