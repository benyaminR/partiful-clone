import { createCardRequestSchema, DEFAULT_EFFECT, DEFAULT_THEME, type Effect, type Theme } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { CoverImage } from '@/features/covers/cover-image'
import { CoverPicker } from '@/features/covers/cover-picker'
import type { PickedCover } from '@/features/covers/picked-cover'
import { eventStyles } from '@/features/events/event-styles'
import { EffectPicker, ThemePicker } from '@/features/events/theme-and-effect-pickers'
import { API_URL } from '@/features/health/api-url'
import { createCard, saveCardCover } from './card-api'
import { CardView } from './card-view'

/** The Card editor, opened from Your Cards: a Cover, title, message, Theme and Effect, with a live preview. */
export function CardEditorScreen() {
  const { authorizedFetch } = useSession()
  const [cover, setCover] = useState<PickedCover>()
  const [isPickingCover, setIsPickingCover] = useState(false)
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME)
  const [effect, setEffect] = useState<Effect>(DEFAULT_EFFECT)
  const [error, setError] = useState<string>()
  const [isSaving, setIsSaving] = useState(false)

  async function save() {
    const request = createCardRequestSchema.safeParse({ title, message, theme, effect })
    if (!request.success) return setError(request.error.issues[0]?.message)

    setIsSaving(true)
    const created = await createCard(API_URL, request.data, authorizedFetch)
    if (!created.isOk) {
      setIsSaving(false)
      return setError(created.message)
    }
    const covered = cover === undefined ? undefined : await saveCardCover(API_URL, created.card.id, cover, authorizedFetch)
    // The Card exists now, even without its Cover: open it instead of keeping the editor, whose next save would make a second Card.
    if (covered?.isOk === false) Alert.alert('Your cover wasn\'t saved', covered.message)
    router.replace(`/card/${created.card.id}`)
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll} keyboardShouldPersistTaps="handled">
      <Pressable testID="card-editor-cover" accessibilityRole="button" accessibilityLabel="Pick a cover" onPress={() => setIsPickingCover(true)}>
        {cover === undefined
          ? <View style={eventStyles.coverPlaceholder}><Text style={eventStyles.secondaryButtonText}>Add a cover</Text></View>
          : <CoverImage testID="card-editor-cover-image" cover={cover} />}
      </Pressable>
      <CoverPicker isVisible={isPickingCover} onClose={() => setIsPickingCover(false)} onPick={setCover} />

      <CardView
        testID="card-editor-preview"
        card={{ title: title.trim() === '' ? 'Untitled Card' : title, message: message.trim(), theme, effect, cover: null }}
      />

      <TextInput
        testID="card-editor-title" style={[eventStyles.input, eventStyles.titleInput]} placeholder="Untitled Card" value={title} onChangeText={setTitle}
      />
      <Text style={eventStyles.label}>Message</Text>
      <TextInput
        testID="card-editor-message" style={[eventStyles.input, eventStyles.multiline]} placeholder="Write your message" multiline
        value={message} onChangeText={setMessage}
      />

      <ThemePicker theme={theme} testIDPrefix="card" onPick={setTheme} />
      <EffectPicker effect={effect} testIDPrefix="card" onPick={setEffect} />

      {error !== undefined && <Text testID="card-editor-error" style={eventStyles.error}>{error}</Text>}
      <Pressable
        testID="card-editor-save" accessibilityRole="button" disabled={isSaving}
        style={[eventStyles.primaryButton, isSaving && eventStyles.disabled]} onPress={save}
      >
        <Text style={eventStyles.primaryButtonText}>Create Card</Text>
      </Pressable>
    </ScrollView>
  )
}
