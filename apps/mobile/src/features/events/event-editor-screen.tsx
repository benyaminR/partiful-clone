import type { CreateEventRequest } from '@partiful-clone/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useState, type ReactNode } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, TextInput, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { savePickedCover, type PickedCover } from '@/features/covers/picked-cover'
import { CoverImage } from '@/features/covers/cover-image'
import { CoverPicker } from '@/features/covers/cover-picker'
import { API_URL } from '@/features/health/api-url'
import { createEvent, publishEvent, updateEvent } from './event-api'
import { readEventEditorInput, toEventEditorInput, type EventEditorInput } from './event-editor-input'
import { eventStyles } from './event-styles'
import { useEvent } from './use-event'

/** The device's IANA timezone, the zone a new Event's times are entered and shown in. */
const deviceTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

const blankInput = (): EventEditorInput => ({
  title: '', startDate: '', startTime: '', endDate: '', endTime: '', timezone: deviceTimezone(), locationText: '', description: '',
})

/** A button under the editor's fields: it submits the checked request, and gives a message to show if that fails. */
interface EditorAction {
  label: string
  testID: string
  isPrimary: boolean
  submit(request: CreateEventRequest): Promise<string | undefined>
}

/** Gives a just-created Event the Cover its Host picked, then Publishes it if they asked to. */
async function coverAndPublish(eventId: string, cover: PickedCover | undefined, shouldPublish: boolean, fetcher: typeof fetch) {
  const covered = cover !== undefined ? await savePickedCover(API_URL, eventId, cover, fetcher) : undefined
  const published = shouldPublish ? await publishEvent(API_URL, eventId, fetcher) : undefined
  return { covered, published }
}

/** The single scrolling Event editor: a Host fills in the Event, then saves it as a Draft or Publishes it. */
export function EventEditorScreen() {
  const { authorizedFetch } = useSession()
  const [formKey, setFormKey] = useState(0)
  const [cover, setCover] = useState<PickedCover>()
  const [isPickingCover, setIsPickingCover] = useState(false)

  async function submit(request: CreateEventRequest, { shouldPublish }: { shouldPublish: boolean }) {
    const created = await createEvent(API_URL, request, authorizedFetch)
    if (!created.isOk) return created.message
    const { covered, published } = await coverAndPublish(created.event.id, cover, shouldPublish, authorizedFetch)

    // The Draft exists now, even if publishing it failed: open its Event page, where its Host can
    // Publish again, instead of keeping the editor, whose next submit would create a second Event.
    if (covered?.isOk === false) Alert.alert('Your cover wasn\'t saved', covered.message)
    if (published?.isOk === false) Alert.alert('Saved as a Draft', published.message)
    setFormKey((key) => key + 1)
    setCover(undefined)
    router.push(`/e/${created.event.id}`)
    return undefined
  }

  return (
    <EventEditorForm
      key={formKey}
      initialInput={blankInput()}
      header={(
        <>
          <Pressable testID="event-cover" accessibilityRole="button" accessibilityLabel="Pick a cover" onPress={() => setIsPickingCover(true)}>
            {cover === undefined
              ? <View style={eventStyles.coverPlaceholder}><Text style={eventStyles.secondaryButtonText}>Add a cover</Text></View>
              : <CoverImage testID="event-cover-image" cover={cover} />}
          </Pressable>
          <CoverPicker isVisible={isPickingCover} onClose={() => setIsPickingCover(false)} onPick={setCover} />
        </>
      )}
      actions={[
        { label: 'Publish', testID: 'event-publish', isPrimary: true, submit: (request) => submit(request, { shouldPublish: true }) },
        { label: 'Save Draft', testID: 'event-save-draft', isPrimary: false, submit: (request) => submit(request, { shouldPublish: false }) },
      ]}
    />
  )
}

/** The Event editor opened from the Host Action Bar's Edit: the Event's details, saved back to it. */
export function EventEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const { event, message } = useEvent(id)

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="event-editor-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  if (event.viewerRole === null) {
    return (
      <View style={eventStyles.centered}>
        <Text testID="event-editor-error" style={eventStyles.error}>Only the Event's Hosts can edit it.</Text>
      </View>
    )
  }

  async function save(request: CreateEventRequest) {
    const updated = await updateEvent(API_URL, id, request, authorizedFetch)
    if (!updated.isOk) return updated.message
    router.back()
    return undefined
  }

  return (
    <EventEditorForm
      key={event.id}
      initialInput={toEventEditorInput(event)}
      actions={[{ label: 'Save', testID: 'event-save', isPrimary: true, submit: save }]}
    />
  )
}

/** The editor's fields and buttons, under an optional `header` such as the new Event's cover picker. */
function EventEditorForm({ initialInput, header, actions }: { initialInput: EventEditorInput, header?: ReactNode, actions: EditorAction[] }) {
  const [input, setInput] = useState(initialInput)
  const [message, setMessage] = useState<string>()
  const [isSubmitting, setIsSubmitting] = useState(false)

  const field = (name: keyof EventEditorInput) => ({
    value: input[name],
    onChangeText: (text: string) => setInput((current) => ({ ...current, [name]: text })),
  })

  async function submit(action: EditorAction) {
    const reading = readEventEditorInput(input)
    if (!reading.isValid) return setMessage(reading.message)

    setIsSubmitting(true)
    const failure = await action.submit(reading.request)
    setIsSubmitting(false)
    setMessage(failure)
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll} keyboardShouldPersistTaps="handled">
      {header}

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
      {actions.map((action) => (
        <Pressable
          key={action.testID} testID={action.testID} accessibilityRole="button" disabled={isSubmitting}
          style={[action.isPrimary ? eventStyles.primaryButton : eventStyles.secondaryButton, isSubmitting && eventStyles.disabled]}
          onPress={() => submit(action)}
        >
          <Text style={action.isPrimary ? eventStyles.primaryButtonText : eventStyles.secondaryButtonText}>{action.label}</Text>
        </Pressable>
      ))}
    </ScrollView>
  )
}
