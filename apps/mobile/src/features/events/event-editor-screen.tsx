import {
  DEFAULT_EFFECT, DEFAULT_THEME, DEFAULT_TITLE_FONT, EFFECTS, MAX_DATE_POLL_OPTIONS, THEMES, TITLE_FONTS, customFieldSchema, formatEventTime, hostDisplayName,
  type CreateEventRequest, type DatePollRequest,
} from '@partiful-clone/shared'
import { router, useLocalSearchParams } from 'expo-router'
import { useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { ActivityIndicator, Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { savePickedCover, type PickedCover } from '@/features/covers/picked-cover'
import { CoverImage } from '@/features/covers/cover-image'
import { CoverPicker } from '@/features/covers/cover-picker'
import { API_URL } from '@/features/health/api-url'
import { CustomFieldsBuilder, EventSectionsBuilder } from './custom-fields-builder'
import { EffectOverlay } from './effect-overlay'
import {
  blankDatePollOption, isSameDatePoll, readPolledEventEditorInput, toDatePollOptionInputs, type DatePollOptionInput,
} from './date-poll-input'
import { createEvent, publishEvent, removeDatePoll, saveDatePoll, updateEvent } from './event-api'
import {
  pickLocationSuggestion, readEventEditorInput, readEventEditorTime, toEventEditorInput, typeLocation, type EventEditorInput,
} from './event-editor-input'
import { EventHeader } from './event-header'
import { Stepper } from './stepper'
import { eventStyles } from './event-styles'
import { ThemeBackground } from './theme-background'
import { pickRandomTheme, THEME_LOOKS } from './themes'
import { titleFontFamily } from './title-fonts'
import { useEvent } from './use-event'
import { useLocationSuggestions } from './use-location-suggestions'

/** The device's IANA timezone, the zone a new Event's times are entered and shown in. */
const deviceTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone

const blankInput = (): EventEditorInput => ({
  title: '', startDate: '', startTime: '', endDate: '', endTime: '', timezone: deviceTimezone(), locationText: '', locationCoordinates: null, locationCity: null, description: '',
  titleFont: DEFAULT_TITLE_FONT, theme: DEFAULT_THEME, effect: DEFAULT_EFFECT, capacity: '', waitlistEnabled: false, plusOneLimit: 0,
  customFields: [], sections: [],
  requiresGuestApproval: false,
})

/**
 * A button under the editor's fields: it submits the checked request, with the Date Poll when the Host polls the Guests
 * instead of setting a date, and gives a message to show if that fails.
 */
interface EditorAction {
  label: string
  testID: string
  isPrimary: boolean
  submit(request: CreateEventRequest, datePoll: DatePollRequest | null): Promise<string | undefined>
}

/** Gives a just-created Event the Cover its Host picked, then Publishes it if they asked to. */
async function coverAndPublish(eventId: string, cover: PickedCover | undefined, shouldPublish: boolean, fetcher: typeof fetch) {
  const covered = cover !== undefined ? await savePickedCover(API_URL, eventId, cover, fetcher) : undefined
  const published = shouldPublish ? await publishEvent(API_URL, eventId, fetcher) : undefined
  return { covered, published }
}

/** The single scrolling Event editor: a Host fills in the Event, then saves it as a Draft or Publishes it. */
export function EventEditorScreen() {
  const { authorizedFetch, stage } = useSession()
  const [formKey, setFormKey] = useState(0)
  const [cover, setCover] = useState<PickedCover>()
  const [isPickingCover, setIsPickingCover] = useState(false)

  async function submit(request: CreateEventRequest, datePoll: DatePollRequest | null, { shouldPublish }: { shouldPublish: boolean }) {
    const created = await createEvent(API_URL, request, authorizedFetch)
    if (!created.isOk) return created.message
    const polled = datePoll === null ? undefined : await saveDatePoll(API_URL, created.event.id, datePoll, authorizedFetch)
    if (polled?.isOk === false) Alert.alert('Your Date Poll wasn\'t saved', polled.message)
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
      hostName={stage.status === 'signed-in' ? hostDisplayName(stage.session.user.email) : ''}
      actions={[
        { label: 'Publish', testID: 'event-publish', isPrimary: true, submit: (request, datePoll) => submit(request, datePoll, { shouldPublish: true }) },
        { label: 'Save Draft', testID: 'event-save-draft', isPrimary: false, submit: (request, datePoll) => submit(request, datePoll, { shouldPublish: false }) },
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

  const isDatePollOpen = event.datePoll !== null && event.datePoll.winningOptionId === null

  async function save(request: CreateEventRequest, datePoll: DatePollRequest | null) {
    // The Date Poll first: the Event's date then already is its soonest Date Poll Option's, so the edit changes no date.
    if (datePoll !== null && !isSameDatePoll(event!.datePoll, datePoll)) {
      const polled = await saveDatePoll(API_URL, id, datePoll, authorizedFetch)
      if (!polled.isOk) return polled.message
    }
    if (datePoll === null && isDatePollOpen) {
      const removed = await removeDatePoll(API_URL, id, authorizedFetch)
      if (!removed.isOk) return removed.message
    }
    const updated = await updateEvent(API_URL, id, request, authorizedFetch)
    if (!updated.isOk) return updated.message
    router.back()
    return undefined
  }

  return (
    <EventEditorForm
      key={event.id}
      initialInput={toEventEditorInput(event)}
      initialDatePollOptions={isDatePollOpen ? toDatePollOptionInputs(event.datePoll!, event.timezone) : null}
      // Once a winner is picked the Date Poll is closed: the Event has a fixed date for good.
      canPollGuests={event.datePoll === null || isDatePollOpen}
      hostName={event.host.displayName}
      actions={[{ label: 'Save', testID: 'event-save', isPrimary: true, submit: save }]}
    />
  )
}

/**
 * The editor's fields under a live preview of the Event as its Guests will see it, Hosted by `hostName`,
 * and under an optional `header` such as the new Event's cover picker. Unless `canPollGuests` is off, the Host can
 * poll the Guests on Date Poll Options instead of setting a date.
 */
function EventEditorForm({ initialInput, initialDatePollOptions = null, canPollGuests = true, hostName, header, actions }: {
  initialInput: EventEditorInput
  /** `null` for a fixed date. */
  initialDatePollOptions?: DatePollOptionInput[] | null
  canPollGuests?: boolean
  hostName: string
  header?: ReactNode
  actions: EditorAction[]
}) {
  const [input, setInput] = useState(initialInput)
  const [datePollOptions, setDatePollOptions] = useState(initialDatePollOptions)
  const [message, setMessage] = useState<string>()
  const [isSubmitting, setIsSubmitting] = useState(false)

  const pick = (picked: Partial<Pick<EventEditorInput, 'titleFont' | 'theme' | 'effect' | 'customFields' | 'sections'>>) =>
    setInput((current) => ({ ...current, ...picked }))

  const field = (name: 'title' | 'startDate' | 'startTime' | 'endDate' | 'endTime' | 'description') => ({
    value: input[name],
    onChangeText: (text: string) => setInput((current) => ({ ...current, [name]: text })),
  })

  async function submit(action: EditorAction) {
    const reading = datePollOptions === null
      ? readEventEditorInput(input)
      : readPolledEventEditorInput(input, datePollOptions)
    if (!reading.isValid) return setMessage(reading.message)

    setIsSubmitting(true)
    const failure = 'datePoll' in reading.request
      ? await action.submit(reading.request.event, reading.request.datePoll)
      : await action.submit(reading.request, null)
    setIsSubmitting(false)
    setMessage(failure)
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll} keyboardShouldPersistTaps="handled">
      {header}

      <EventEditorPreview input={input} isDateTbd={datePollOptions !== null} hostName={hostName} />

      <TextInput
        testID="event-title" style={[eventStyles.input, eventStyles.titleInput, { fontFamily: titleFontFamily(input.titleFont) }]}
        placeholder="Untitled Event" {...field('title')}
      />

      <Text style={eventStyles.label}>Title Font</Text>
      <View style={eventStyles.chips}>
        {TITLE_FONTS.map((titleFont) => (
          <Chip
            key={titleFont} testID={`event-title-font-${titleFont}`} label={titleFont} isSelected={input.titleFont === titleFont}
            fontFamily={titleFontFamily(titleFont)} onPress={() => pick({ titleFont })}
          />
        ))}
      </View>

      <View style={eventStyles.row}>
        <Text style={[eventStyles.label, eventStyles.rowItem]}>Theme: {input.theme}</Text>
        <Pressable testID="event-theme-randomize" accessibilityRole="button" onPress={() => pick({ theme: pickRandomTheme(input.theme) })}>
          <Text style={eventStyles.hint}>🎲 Randomize</Text>
        </Pressable>
      </View>
      <View style={eventStyles.chips}>
        {THEMES.map(({ name }) => (
          <Pressable
            key={name} testID={`event-theme-${name}`} accessibilityRole="button" accessibilityLabel={name}
            accessibilityState={{ selected: input.theme === name }} onPress={() => pick({ theme: name })}
            style={[eventStyles.swatch, THEME_LOOKS[name].background, input.theme === name && eventStyles.swatchSelected]}
          />
        ))}
      </View>

      <Text style={eventStyles.label}>Effect</Text>
      <View style={eventStyles.chips}>
        {EFFECTS.map((effect) => (
          <Chip key={effect} testID={`event-effect-${effect}`} label={effect} isSelected={input.effect === effect} onPress={() => pick({ effect })} />
        ))}
      </View>

      {canPollGuests && <PollGuestsSwitch isPolling={datePollOptions !== null} onChange={setDatePollOptions} />}
      {datePollOptions === null
        ? (
            <>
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
            </>
          )
        : <DatePollOptionsEditor options={datePollOptions} onChange={setDatePollOptions} />}
      <Text testID="event-timezone" style={eventStyles.hint}>Times are in {input.timezone}</Text>

      <LocationField input={input} setInput={setInput} />

      <Text style={eventStyles.label}>Description</Text>
      <TextInput
        testID="event-description" style={[eventStyles.input, eventStyles.multiline]} placeholder="Tell your Guests what to expect"
        multiline {...field('description')}
      />

      <CapacityFields input={input} setInput={setInput} />

      <Text style={eventStyles.label}>Custom fields</Text>
      <CustomFieldsBuilder customFields={input.customFields} onChange={(customFields) => pick({ customFields })} />

      <Text style={eventStyles.label}>Sections</Text>
      <EventSectionsBuilder sections={input.sections} onChange={(sections) => pick({ sections })} />

      <RequireGuestApprovalSwitch
        value={input.requiresGuestApproval} onChange={(requiresGuestApproval) => setInput((current) => ({ ...current, requiresGuestApproval }))}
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

/** 'Poll your guests': on, it starts the Date Poll with two blank Date Poll Options; off, the Event has a fixed date. */
function PollGuestsSwitch({ isPolling, onChange }: { isPolling: boolean, onChange: (options: DatePollOptionInput[] | null) => void }) {
  return (
    <View style={eventStyles.row}>
      <View style={eventStyles.rowItem}>
        <Text style={eventStyles.label}>Poll your guests</Text>
        <Text style={eventStyles.hint}>Offer a few dates, let Guests vote, then pick one</Text>
      </View>
      <Switch
        testID="event-poll-guests" accessibilityLabel="Poll your guests" value={isPolling}
        onValueChange={(isOn) => onChange(isOn ? [blankDatePollOption(), blankDatePollOption()] : null)}
      />
    </View>
  )
}

/** The Date Poll Options a Host polls the Guests on: a date, a start and an optional end each, at least two of them. */
function DatePollOptionsEditor({ options, onChange }: { options: DatePollOptionInput[], onChange: (options: DatePollOptionInput[]) => void }) {
  const change = (index: number, changed: Partial<DatePollOptionInput>) =>
    onChange(options.map((option, at) => at === index ? { ...option, ...changed } : option))
  return (
    <>
      {options.map((option, index) => (
        <View key={index} testID={`date-poll-option-input-${index}`} style={eventStyles.builderRow}>
          <View style={eventStyles.headerRow}>
            <Text style={eventStyles.label}>Date {index + 1}</Text>
            {options.length > 2 && (
              <Pressable testID={`date-poll-option-remove-${index}`} accessibilityRole="button" onPress={() => onChange(options.filter((_, at) => at !== index))}>
                <Text style={[eventStyles.textButton, eventStyles.destructiveText]}>Remove</Text>
              </Pressable>
            )}
          </View>
          <TextInput
            testID={`date-poll-option-date-${index}`} style={eventStyles.input} placeholder="YYYY-MM-DD" value={option.date}
            onChangeText={(date) => change(index, { date })}
          />
          <View style={eventStyles.row}>
            <TextInput
              testID={`date-poll-option-start-${index}`} style={[eventStyles.input, eventStyles.rowItem]} placeholder="Starts HH:MM" value={option.startTime}
              onChangeText={(startTime) => change(index, { startTime })}
            />
            <TextInput
              testID={`date-poll-option-end-${index}`} style={[eventStyles.input, eventStyles.rowItem]} placeholder="Ends (optional)" value={option.endTime}
              onChangeText={(endTime) => change(index, { endTime })}
            />
          </View>
        </View>
      ))}
      {options.length < MAX_DATE_POLL_OPTIONS && (
        <Pressable testID="date-poll-option-add" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={() => onChange([...options, blankDatePollOption()])}>
          <Text style={eventStyles.secondaryButtonText}>+ Add a date</Text>
        </Pressable>
      )}
    </>
  )
}

/** The Location text, the suggestions typing it brings up, and a hint once a picked one pins it on the map. */
function LocationField({ input, setInput }: {
  input: EventEditorInput
  setInput: Dispatch<SetStateAction<EventEditorInput>>
}) {
  const locationSuggestions = useLocationSuggestions()
  return (
    <>
      <Text style={eventStyles.label}>Location</Text>
      <TextInput
        testID="event-location" style={eventStyles.input} placeholder="Where is it?" value={input.locationText}
        onChangeText={(text) => {
          setInput((current) => typeLocation(current, text))
          locationSuggestions.type(text)
        }}
      />
      {locationSuggestions.suggestions.map((suggestion, index) => (
        <Pressable
          key={`${suggestion.label}-${index}`} testID={`event-location-suggestion-${index}`} accessibilityRole="button"
          style={eventStyles.menuRow}
          onPress={() => {
            setInput((current) => pickLocationSuggestion(current, suggestion))
            locationSuggestions.clear()
          }}
        >
          <Text style={eventStyles.menuRowText}>{suggestion.label}</Text>
        </Pressable>
      ))}
      {input.locationCoordinates !== null && <Text testID="event-location-pinned" style={eventStyles.hint}>📍 Pinned on the map</Text>}
    </>
  )
}

/** Capacity (blank for Unlimited), the Waitlist toggle and the Plus One limit. */
function CapacityFields({ input, setInput }: {
  input: EventEditorInput
  setInput: Dispatch<SetStateAction<EventEditorInput>>
}) {
  return (
    <>
      <Text style={eventStyles.label}>Capacity</Text>
      <TextInput
        testID="event-capacity" style={eventStyles.input} placeholder="Unlimited" keyboardType="number-pad" value={input.capacity}
        onChangeText={(capacity) => setInput((current) => ({ ...current, capacity }))}
      />
      <Text style={eventStyles.hint}>Going spots, Plus Ones included. Leave blank for Unlimited.</Text>
      <View style={[eventStyles.row, eventStyles.stepper]}>
        <Text style={[eventStyles.detail, eventStyles.rowItem]}>Waitlist when full</Text>
        <Switch
          testID="event-waitlist" accessibilityLabel="Waitlist when full" value={input.waitlistEnabled}
          onValueChange={(waitlistEnabled) => setInput((current) => ({ ...current, waitlistEnabled }))}
        />
      </View>
      <Stepper
        testID="event-plus-one-limit" label="Plus Ones per Guest" count={input.plusOneLimit} canDecrease={input.plusOneLimit > 0} canIncrease
        onStep={(step) => setInput((current) => ({ ...current, plusOneLimit: Math.max(0, current.plusOneLimit + step) }))}
      />
    </>
  )
}

/** The Event as its Guests will see it, Hosted by `hostName`, with placeholders for the fields not filled in yet; "Date TBD" while it polls the Guests. */
function EventEditorPreview({ input, isDateTbd, hostName }: { input: EventEditorInput, isDateTbd: boolean, hostName: string }) {
  const previewTime = readEventEditorTime(input)
  return (
    <ThemeBackground testID="event-preview" theme={input.theme} style={eventStyles.preview}>
      <EventHeader
        title={input.title.trim() === '' ? 'Untitled Event' : input.title} titleFont={input.titleFont} theme={input.theme}
        time={isDateTbd ? 'Date TBD' : previewTime.isValid ? formatEventTime(previewTime.request) : 'Date and time'}
        locationText={input.locationText.trim() === '' ? null : input.locationText} hostLine={`Hosted by ${hostName}`}
        description={input.description.trim() === '' ? null : input.description}
        customFields={input.customFields
          .filter(({ label }) => label.trim() !== '')
          .map(({ label, icon, url }) => ({ label, icon, url: customFieldSchema.shape.url.safeParse(url).data ?? null }))}
        sections={input.sections.filter(({ title }) => title.trim() !== '')}
      />
      <EffectOverlay effect={input.effect} />
    </ThemeBackground>
  )
}

/** The Event's Require Guest Approval setting. */
function RequireGuestApprovalSwitch({ value, onChange }: { value: boolean, onChange: (requiresGuestApproval: boolean) => void }) {
  return (
    <View style={eventStyles.row}>
      <View style={eventStyles.rowItem}>
        <Text style={eventStyles.label}>Require Guest Approval</Text>
        <Text style={eventStyles.hint}>Guests who RSVP Going or Maybe wait until you approve them</Text>
      </View>
      <Switch testID="event-requires-guest-approval" accessibilityLabel="Require Guest Approval" value={value} onValueChange={onChange} />
    </View>
  )
}

function Chip({ label, testID, isSelected, fontFamily, onPress }: {
  label: string
  testID: string
  isSelected: boolean
  fontFamily?: string
  onPress: () => void
}) {
  return (
    <Pressable
      testID={testID} accessibilityRole="button" accessibilityState={{ selected: isSelected }}
      style={[eventStyles.tab, isSelected && eventStyles.tabSelected]} onPress={onPress}
    >
      <Text style={[eventStyles.tabText, isSelected && eventStyles.tabTextSelected, fontFamily !== undefined && { fontFamily }]}>{label}</Text>
    </Pressable>
  )
}
