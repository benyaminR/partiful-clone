import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, TextInput, View } from 'react-native'
import { eventStyles } from '@/features/events/event-styles'
import { useCommunityRooms } from './use-room'

/** The Community's Rooms on its Home tab, each opening the Room; Owners and Admins get "+" to make another. */
export function RoomsList({ communityId, managesRooms }: { communityId: string, managesRooms: boolean }) {
  const { rooms, message, create } = useCommunityRooms(communityId)
  const [isCreating, setIsCreating] = useState(false)
  const [name, setName] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [refusal, setRefusal] = useState<string>()

  async function submit() {
    setIsSaving(true)
    const refused = await create(name)
    setIsSaving(false)
    setRefusal(refused)
    if (refused !== undefined) return
    setName('')
    setIsCreating(false)
  }

  return (
    <View testID="community-rooms" style={{ gap: 8 }}>
      <View style={eventStyles.headerRow}>
        <Text style={eventStyles.label}>Rooms</Text>
        {managesRooms && (
          <Pressable testID="community-room-create" accessibilityRole="button" accessibilityLabel="Make a Room" onPress={() => setIsCreating(!isCreating)}>
            <Text style={eventStyles.textButton}>+</Text>
          </Pressable>
        )}
      </View>
      {isCreating && (
        <View style={eventStyles.row}>
          <TextInput testID="community-room-name" style={[eventStyles.input, { flex: 1 }]} value={name} onChangeText={setName} placeholder="Room name" autoFocus />
          <Pressable
            testID="community-room-save" accessibilityRole="button" disabled={isSaving || name.trim() === ''}
            style={(isSaving || name.trim() === '') && eventStyles.disabled} onPress={submit}
          >
            <Text style={eventStyles.textButton}>Make</Text>
          </Pressable>
        </View>
      )}
      {refusal !== undefined && <Text testID="community-room-error" style={eventStyles.error}>{refusal}</Text>}
      {message !== undefined && <Text style={eventStyles.error}>{message}</Text>}
      {rooms?.map((room) => (
        <Pressable
          key={room.id} testID={`community-room-${room.name}`} accessibilityRole="button" style={eventStyles.card}
          onPress={() => router.push(`/c/${communityId}/rooms/${room.id}`)}
        >
          <Text style={eventStyles.cardTitle}># {room.name}</Text>
          {room.onlyAdminsPost && <Text style={eventStyles.hint}>Only the Owner and Admins post</Text>}
        </Pressable>
      ))}
    </View>
  )
}
