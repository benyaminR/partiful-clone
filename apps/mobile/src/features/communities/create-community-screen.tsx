import { VISIBILITIES, type Visibility } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { useState } from 'react'
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { eventStyles } from '@/features/events/event-styles'
import { API_URL } from '@/features/health/api-url'
import type { PickedPhoto } from '@/features/profile/profile-api'
import { choosePhoto } from '@/features/profile/profile-photo-picker'
import { createCommunity, uploadCommunityAvatar } from './community-api'
import { CommunityAvatar } from './community-avatar'
import { readCreateCommunityInput, type CreateCommunityInput } from './create-community-input'

/** What each Visibility means for a Community, as the screen explains it. */
const VISIBILITY_HINTS = {
  Private: 'Users join through its Community Invite Link, or when you add them',
  Public: 'Anyone can find and join it',
} as const

/** Create Community: name, avatar, welcome description, Private or Public, and an optional location shown as a badge. */
export function CreateCommunityScreen() {
  const { authorizedFetch } = useSession()
  const [input, setInput] = useState<CreateCommunityInput>({ name: '', welcomeDescription: '', visibility: 'Private', location: '' })
  const [avatar, setAvatar] = useState<PickedPhoto>()
  const [message, setMessage] = useState<string>()
  const [isCreating, setIsCreating] = useState(false)

  const change = (changed: Partial<CreateCommunityInput>) => setInput((current) => ({ ...current, ...changed }))

  async function pickAvatar() {
    const picked = await choosePhoto()
    if (picked !== undefined) setAvatar(picked)
  }

  async function create() {
    const reading = readCreateCommunityInput(input)
    if (!reading.isValid) {
      setMessage(reading.message)
      return
    }
    setIsCreating(true)
    const created = await createCommunity(API_URL, reading.request, authorizedFetch)
    if (!created.isOk) {
      setIsCreating(false)
      setMessage(created.message)
      return
    }
    // The Community exists even if its avatar fails to upload; its Owner can still see it.
    if (avatar !== undefined) await uploadCommunityAvatar(API_URL, created.community.id, avatar, authorizedFetch)
    setIsCreating(false)
    router.replace(`/c/${created.community.id}`)
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll} keyboardShouldPersistTaps="handled">
      <Pressable testID="create-community-avatar" accessibilityRole="button" accessibilityLabel="Choose an avatar" onPress={pickAvatar} style={{ alignSelf: 'center' }}>
        {avatar === undefined
          ? <CommunityAvatar avatarUrl={null} name={input.name || '+'} size={96} />
          : <Image testID="create-community-avatar-picked" source={{ uri: avatar.uri }} style={{ width: 96, height: 96, borderRadius: 24 }} />}
      </Pressable>
      <Text style={[eventStyles.hint, { textAlign: 'center' }]}>{avatar === undefined ? 'Add an avatar' : 'Avatar picked'}</Text>

      <Text style={eventStyles.label}>Name</Text>
      <TextInput
        testID="create-community-name" style={eventStyles.input} placeholder="Community name" value={input.name}
        onChangeText={(name) => change({ name })}
      />

      <Text style={eventStyles.label}>Welcome description</Text>
      <TextInput
        testID="create-community-welcome-description" style={[eventStyles.input, eventStyles.multiline]} multiline
        placeholder="Say hi to new Community Members" value={input.welcomeDescription} onChangeText={(welcomeDescription) => change({ welcomeDescription })}
      />

      <Text style={eventStyles.label}>Visibility</Text>
      <View style={eventStyles.chips}>
        {VISIBILITIES.map((visibility: Visibility) => (
          <Pressable
            key={visibility} testID={`create-community-visibility-${visibility}`} accessibilityRole="button"
            accessibilityState={{ selected: input.visibility === visibility }}
            style={[eventStyles.tab, input.visibility === visibility && eventStyles.tabSelected]} onPress={() => change({ visibility })}
          >
            <Text style={[eventStyles.tabText, input.visibility === visibility && eventStyles.tabTextSelected]}>{visibility}</Text>
          </Pressable>
        ))}
      </View>
      <Text style={eventStyles.hint}>{VISIBILITY_HINTS[input.visibility]}</Text>

      <Text style={eventStyles.label}>Location (optional)</Text>
      <TextInput
        testID="create-community-location" style={eventStyles.input} placeholder="e.g. Brooklyn" value={input.location}
        onChangeText={(location) => change({ location })}
      />

      {message !== undefined && <Text testID="create-community-message" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="create-community-submit" accessibilityRole="button" disabled={isCreating}
        style={[eventStyles.primaryButton, isCreating && eventStyles.disabled]} onPress={create}
      >
        <Text style={eventStyles.primaryButtonText}>Create Community</Text>
      </Pressable>
    </ScrollView>
  )
}
