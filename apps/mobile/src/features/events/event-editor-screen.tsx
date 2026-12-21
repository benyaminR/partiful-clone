import { router } from 'expo-router'
import { useState } from 'react'
import { Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { savePickedCover, type PickedCover } from '@/features/covers/picked-cover'
import { CoverImage } from '@/features/covers/cover-image'
import { CoverPicker } from '@/features/covers/cover-picker'
import { API_URL } from '@/features/health/api-url'
import { createEvent, publishEvent } from './event-api'
import { readEventEditorInput, type EventEditorInput } from './event-editor-input'
import { eventStyles } from './event-styles'

/** The device's IANA timezone, the zone a new Event's times are entered and shown in. */
const deviceTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

const blankInput = (): EventEditorInput => ({
  title: '', startDate: '', startTime: '', endDate: '', endTime: '', timezone: deviceTimezone(), locationText: '', description: '',
})

/** Gives a just-created Event the Cover its Host picked, then Publishes it if they asked to. */
async function coverAndPublish(eventId: string, cover: PickedCover | undefined, shouldPublish: boolean, fetcher: typeof fetch) {
  const covered = cover !== undefined ? await savePickedCover(API_URL, eventId, cover, fetcher) : undefined
  const published = shouldPublish ? await publishEvent(API_URL, eventId, fetcher) : undefined
  return { covered, published }
}

/** The single scrolling Event editor: a Host fills in the Event, then saves it as a Draft or Publishes it. */
export function EventEditorScreen() {
  const { authorizedFetch } = useSession()
  const [input, setInput] = useState(blankInput)
  const [message, setMessage] = useState<string>()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [cover, setCover] = useState<PickedCover>()
  const [isPickingCover, setIsPickingCover] = useState(false)

  const field = (name: keyof EventEditorInput) => ({
    value: input[name],
    onChangeText: (text: string) => setInput((current) => ({ ...current, [name]: text })),
  })

  async function submit({ shouldPublish }: { shouldPublish: boolean }) {
    const reading = readEventEditorInput(input)
    if (!reading.isValid) return setMessage(reading.message)

    setIsSubmitting(true)
    const created = await createEvent(API_URL, reading.request, authorizedFetch)
    if (!created.isOk) {
      setIsSubmitting(false)
      return setMessage(created.message)
    }
    const { covered, published } = await coverAndPublish(created.event.id, cover, shouldPublish, authorizedFetch)
    setIsSubmitting(false)

    // The Draft exists now, even if publishing it failed: open its Event page, where its Host can
    // Publish again, instead of keeping the editor, whose next submit would create a second Event.
    if (covered?.isOk === false) Alert.alert('Your cover wasn\'t saved', covered.message)
    if (published?.isOk === false) Alert.alert('Saved as a Draft', published.message)
    setMessage(undefined)
    setInput(blankInput())
    setCover(undefined)
    router.push(`/e/${created.event.id}`)
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll} keyboardShouldPersistTaps="handled">
      <Pressable testID="event-cover" accessibilityRole="button" accessibilityLabel="Pick a cover" onPress={() => setIsPickingCover(true)}>
        {cover === undefined
          ? <View style={eventStyles.coverPlaceholder}><Text style={eventStyles.secondaryButtonText}>Add a cover</Text></View>
          : <CoverImage testID="event-cover-image" cover={cover} />}
      </Pressable>
      <CoverPicker isVisible={isPickingCover} onClose={() => setIsPickingCover(false)} onPick={setCover} />

      <TextInput testID="event-title" style={[eventStyles.input, eventStyles.titleInput]} placeholder="Untitled Event" {...field('title')} />

      <Text style={eventStyles.label}>Starts</Text>
      <View style={eventStyles.row}>
        <TextInput testID="event-start-date" style={[eventStyles.input, eventStyles.rowItem]} placeholder="YYYY-MM-DD" {...field('startDate')} />
        <TextInput testID="event-start-time" style={[eventStyles.input, eventStyles.rowItem]} placeholder="HH:MM" {...field('startTime')} />
      </View>
      <Text style={eventStyles.label}>Ends (optional)</Text>
      <View style={eventStyles.row}>
        <TextInput testID="event-end-date" style={[eventStyles.input, eventStyles.rowItem]} placeholder="Same day" {...field('endDate')} />
        <TextInput testID="event-end-time" style={[eventStyles.input, eventStyles.rowItem]} placeholder="HH:MM" {...field('endTime')} />
      </View>
      <Text testID="event-timezone" style={eventStyles.hint}>Times are in {input.timezone}</Text>

      <Text style={eventStyles.label}>Location</Text>
      <TextInput testID="event-location" style={eventStyles.input} placeholder="Where is it?" {...field('locationText')} />

      <Text style={eventStyles.label}>Description</Text>
      <TextInput
        testID="event-description" style={[eventStyles.input, eventStyles.multiline]} placeholder="Tell your Guests what to expect"
        multiline {...field('description')}
      />

      {message !== undefined && <Text testID="event-editor-error" style={eventStyles.error}>{message}</Text>}
      <Pressable
        testID="event-publish" accessibilityRole="button" disabled={isSubmitting}
        style={[eventStyles.primaryButton, isSubmitting && eventStyles.disabled]} onPress={() => submit({ shouldPublish: true })}
      >
        <Text style={eventStyles.primaryButtonText}>Publish</Text>
      </Pressable>
      <Pressable
        testID="event-save-draft" accessibilityRole="button" disabled={isSubmitting}
        style={[eventStyles.secondaryButton, isSubmitting && eventStyles.disabled]} onPress={() => submit({ shouldPublish: false })}
      >
        <Text style={eventStyles.secondaryButtonText}>Save Draft</Text>
      </Pressable>
    </ScrollView>
  )
}
