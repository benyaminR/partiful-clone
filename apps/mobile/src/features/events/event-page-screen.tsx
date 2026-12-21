import { type Cover, type EventPage, type GuestListPreview, type RsvpRequest, type TicketCheckoutRequest } from '@partiful-clone/shared'
import { router, Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { ActivityFeedSection } from '@/features/activity-feed/activity-feed-section'
import { useSession } from '@/features/auth/session-provider'
import { savePickedCover, type PickedCover } from '@/features/covers/picked-cover'
import { CoverImage } from '@/features/covers/cover-image'
import { CoverPicker } from '@/features/covers/cover-picker'
import { API_URL } from '@/features/health/api-url'
import { OptOutOfHost } from '@/features/settings/opt-out-of-host'
import { ChipInCard } from './chip-in-card'
import { DatePollCard } from './date-poll-card'
import { eventTimeLabel } from './date-poll-input'
import { hiddenAddressHint } from './display-and-privacy'
import { EffectOverlay } from './effect-overlay'
import { checkOutTickets, publishEvent, rsvp, setPaidFlag } from './event-api'
import { EventHeader } from './event-header'
import { eventStyles } from './event-styles'
import { getTicketsLabel, isTicketed } from './get-tickets'
import { GetTicketsModal } from './get-tickets-modal'
import { formatGuestCounts, initialsOf } from './guest-list-preview'
import { EventShareButtons } from './event-share-buttons'
import { HostActionBar, MoreMenu } from './host-action-bar'
import { moreMenuEntries } from './more-menu-entries'
import { HostCard, InterestedAndRemindMe, isPublishedPublic, TimezonePills } from './public-event-extras'
import { formatSpotsLeft, stepPlusOnes } from './plus-ones'
import { asksQuestionnaire } from './questionnaire-answers'
import { QuestionnaireSheet } from './questionnaire-sheet'
import { formatRsvpDeadline, offeredRsvpGuestStatuses, rsvpButtonLook } from './rsvp-bar'
import { rsvpStatusNote } from './rsvp-status-note'
import { Stepper } from './stepper'
import { ThemeBackground } from './theme-background'
import { useEvent } from './use-event'

/**
 * The Event page: title, date/time with timezone, location, description, Custom Fields, Event Sections, Host, Guest List Preview
 * and the Event's link with Copy link and Share, drawn in the Event's Title Font and Theme under its
 * Effect, the same for every viewer. Its Host and Cohosts get the Host Action Bar; the Host can
 * publish a Draft here; anyone can RSVP to a Published Event. A Published Public Event adds Timezone pills, the Interested star, Remind me and a Host card with Follow. An Event polling its Guests shows "Date TBD" and its Date Poll. An Event with a Chip In shows its Chip In card, and every Event its live Activity Feed. A Cancelled Event shows a Cancelled banner.
 */
export function EventPageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const { event, setEvent, message, setMessage } = useEvent(id)
  const [isPublishing, setIsPublishing] = useState(false)
  const [isRsvping, setIsRsvping] = useState(false)
  const [isSettingPaidFlag, setIsSettingPaidFlag] = useState(false)
  // The Timezone pill picked; the Event's own zone until the viewer picks theirs.
  const [shownTimezone, setShownTimezone] = useState<string>()

  async function publish() {
    setIsPublishing(true)
    const result = await publishEvent(API_URL, id, authorizedFetch)
    setIsPublishing(false)
    if (result.isOk) setEvent((page) => page === undefined ? undefined : { ...page, ...result.event })
    else setMessage(result.message)
  }

  async function chooseGuestStatus(request: RsvpRequest) {
    setIsRsvping(true)
    const result = await rsvp(API_URL, id, request, authorizedFetch)
    setIsRsvping(false)
    if (result.isOk) {
      setEvent(result.event)
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  async function changePaidFlag(hasPaid: boolean) {
    setIsSettingPaidFlag(true)
    const result = await setPaidFlag(API_URL, id, hasPaid, authorizedFetch)
    setIsSettingPaidFlag(false)
    if (result.isOk) {
      setEvent(result.event)
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  async function changeCover(cover: PickedCover) {
    const result = await savePickedCover(API_URL, id, cover, authorizedFetch)
    if (result.isOk) setEvent((page) => page === undefined ? undefined : { ...page, ...result.event })
    else setMessage(result.message)
  }

  if (event === undefined) {
    return (
      <View style={eventStyles.centered}>
        {message === undefined ? <ActivityIndicator /> : <Text testID="event-page-error" style={eventStyles.error}>{message}</Text>}
      </View>
    )
  }

  return (
    <ThemeBackground testID="event-page" theme={event.theme} style={eventStyles.screen}>
      <ScrollView contentContainerStyle={[eventStyles.themedScroll, event.viewerRole !== null && eventStyles.scrollAboveActionBar]}>
        <Stack.Screen options={{ title: event.title }} />
        {event.status === 'Cancelled' && <CancelledBanner />}
        <EventPageCover cover={event.cover} canChangeCover={event.viewerRole !== null} onPick={changeCover} />
        <EventDetails event={event} shownTimezone={shownTimezone ?? event.timezone} />
        {isPublishedPublic(event) && <TimezonePills event={event} shownTimezone={shownTimezone ?? event.timezone} onPick={setShownTimezone} />}
        {isPublishedPublic(event) && <HostCard event={event} onChange={setEvent} />}
        <DatePollCard event={event} onChange={setEvent} />
        <GuestListPreviewCard preview={event.guestListPreview} onOpen={() => router.push(`/e/${event.id}/guests`)} />
        <Pressable testID="event-page-photo-album" accessibilityRole="button" style={eventStyles.card} onPress={() => router.push(`/album/${event.id}`)}>
          <Text style={eventStyles.cardTitle}>Photo Album</Text>
        </Pressable>
        <ChipInCard event={event} isSettingPaidFlag={isSettingPaidFlag} onSetPaidFlag={changePaidFlag} />
        <EventPageRsvp event={event} isRsvping={isRsvping} onChoose={chooseGuestStatus} onBought={(bought) => { setEvent(bought); setMessage(undefined) }} />
        {isPublishedPublic(event) && <InterestedAndRemindMe event={event} onChange={setEvent} />}
        {message !== undefined && <Text testID="event-page-message" style={eventStyles.error}>{message}</Text>}
        {event.viewerRole !== null && event.status === 'Draft' && (
          <PublishButton isPublishing={isPublishing} onPress={publish} />
        )}
        <ActivityFeedSection key={activityFeedKey(event)} eventId={event.id} />
        {event.viewerRole === null && <GuestActions event={event} onChange={setEvent} />}
        <EventLinkBox event={event} />
      </ScrollView>
      <EffectOverlay effect={event.effect} />
      <HostActionBar
        event={event} onChange={setEvent}
        onCancel={(cancelled) => setEvent((page) => page === undefined ? undefined : { ...page, ...cancelled, acceptsRsvps: false })}
      />
    </ThemeBackground>
  )
}

/**
 * The Activity Feed's key: the viewer's Guest Status, which decides whether they may comment, so an RSVP reads the feed again;
 * and the Date Poll's winner, whose pick posts to it.
 */
const activityFeedKey = (event: EventPage) => `${event.viewerGuestStatus ?? 'none'}-${event.datePoll?.winningOptionId ?? 'none'}`

/** A Published Event's link with Copy link and Share. */
function EventLinkBox({ event }: { event: EventPage }) {
  if (event.status !== 'Published') return null
  return (
    <View style={eventStyles.linkBox}>
      <Text style={eventStyles.label}>Event link</Text>
      <Text testID="event-page-link" selectable style={eventStyles.detail}>{event.link}</Text>
      <EventShareButtons event={event} />
    </View>
  )
}

/** For a viewer without the Host Action Bar: Invite Mutuals, when they may invite Mutuals to the Published Event, and the More button, unless their More menu has no entries. */
function GuestActions({ event, onChange }: { event: EventPage, onChange: (event: EventPage) => void }) {
  return (
    <>
      {event.canViewerInviteMutuals && event.status === 'Published' && (
        <Pressable testID="event-page-invite-mutuals" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={() => router.push(`/e/${event.id}/invite`)}>
          <Text style={eventStyles.secondaryButtonText}>Invite Mutuals</Text>
        </Pressable>
      )}
      {moreMenuEntries(event).length > 0 && <GuestMoreButton event={event} onChange={onChange} />}
    </>
  )
}

/** For a viewer without the Host Action Bar: the More button that opens their More menu (Add to calendar, Mute Event). */
function GuestMoreButton({ event, onChange }: { event: EventPage, onChange: (event: EventPage) => void }) {
  const [isOpen, setIsOpen] = useState(false)
  return (
    <>
      <Pressable testID="event-page-more" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={() => setIsOpen(true)}>
        <Text style={eventStyles.secondaryButtonText}>More</Text>
      </Pressable>
      <MoreMenu event={event} isOpen={isOpen} onClose={() => setIsOpen(false)} onCancel={() => undefined} onChange={onChange} />
    </>
  )
}

/** Tops a Cancelled Event's page, which stays viewable. */
function CancelledBanner() {
  return (
    <View testID="event-cancelled-banner" accessibilityRole="alert" style={eventStyles.cancelledBanner}>
      <Text style={eventStyles.cancelledBannerTitle}>Cancelled</Text>
      <Text style={eventStyles.cancelledBannerText}>The Host cancelled this Event.</Text>
    </View>
  )
}

/** The Event's Draft badge, title, date/time in `shownTimezone`, location, Host, description, Custom Fields, Event Sections and the Community it is linked to. */
function EventDetails({ event, shownTimezone }: { event: EventPage, shownTimezone: string }) {
  return (
    <>
        {event.status === 'Draft' && (
          <View testID="event-status" style={eventStyles.badge}><Text style={eventStyles.badgeText}>{event.status}</Text></View>
        )}
        <EventHeader
          title={event.title} titleFont={event.titleFont} theme={event.theme} time={eventTimeLabel({ ...event, timezone: shownTimezone })}
          locationText={event.locationText} hostLine={`Hosted by ${event.host.displayName}`}
          onHostPress={() => router.push(`/u/${event.host.id}`)} description={event.description}
          customFields={event.customFields} sections={event.sections}
        />
        <HiddenAddressHint event={event} />
        {event.linkedCommunity !== null && (
          <Pressable testID="event-linked-community" accessibilityRole="link" onPress={() => router.push(`/c/${event.linkedCommunity!.id}`)}>
            <Text style={eventStyles.hint}>Part of {event.linkedCommunity.name}</Text>
          </Pressable>
        )}
    </>
  )
}

/**
 * The RSVP bar, hidden from a Declined Guest and when the Event accepts no RSVPs, the RSVP Deadline note, and the note
 * for a Pending or Declined Guest, and Opt-Out of the Host's invites for an Invited Guest. A ticketed Event's RSVP bar has Get tickets in place of Going.
 */
function EventPageRsvp({ event, isRsvping, onChoose, onBought }: {
  event: EventPage
  isRsvping: boolean
  onChoose: (request: RsvpRequest) => void
  onBought: (event: EventPage) => void
}) {
  const statusNote = rsvpStatusNote(event.viewerGuestStatus)
  return (
    <>
      {event.acceptsRsvps && event.viewerGuestStatus !== 'Declined' && isTicketed(event) && <GetTickets event={event} onBought={onBought} />}
      {event.acceptsRsvps && event.viewerGuestStatus !== 'Declined' && (
        // Keyed on the viewer's Plus Ones so the stepper starts over from what the API recorded after each RSVP.
        <RsvpBar key={event.viewerPlusOnes} event={event} isRsvping={isRsvping} onChoose={onChoose} />
      )}
      <RsvpDeadlineNote event={event} />
      {statusNote !== undefined && <Text testID="event-page-rsvp-status" style={eventStyles.hint}>{statusNote}</Text>}
      {event.viewerGuestStatus === 'Invited' && <OptOutOfHost host={event.host} />}
    </>
  )
}

/** A Published Event's RSVP Deadline, or that RSVPs are closed once it has passed. */
function RsvpDeadlineNote({ event }: { event: EventPage }) {
  if (event.status !== 'Published' || event.rsvpOptions.rsvpDeadline === null) return null
  return (
    <Text testID="rsvp-deadline" style={eventStyles.hint}>
      {event.acceptsRsvps ? formatRsvpDeadline(event.rsvpOptions.rsvpDeadline, event.timezone) : 'RSVPs are closed'}
    </Text>
  )
}

/**
 * Going / Maybe / Can't Go (no Maybe while it is disabled) in the Event's RSVP Button Style, with the viewer's current choice
 * selected, the spots the Event has left and, when the Event allows Plus Ones, a Plus One stepper up to its limit.
 * Going and Maybe open the Questionnaire sheet first while the Event's Questionnaire is on.
 */
function RsvpBar({ event, isRsvping, onChoose }: {
  event: EventPage
  isRsvping: boolean
  onChoose: (request: RsvpRequest) => void
}) {
  const { viewerGuestStatus, viewerPlusOnes, plusOneLimit } = event
  // Starts at the Plus Ones the viewer already brings; an RSVP sends whatever the stepper shows.
  const [plusOnes, setPlusOnes] = useState(viewerPlusOnes)
  const [answeringFor, setAnsweringFor] = useState<RsvpRequest['guestStatus']>()
  const spotsLeft = formatSpotsLeft(event)

  function choose(guestStatus: RsvpRequest['guestStatus']) {
    if (asksQuestionnaire(event.questionnaire, guestStatus)) setAnsweringFor(guestStatus)
    else onChoose({ guestStatus, plusOnes: stepPlusOnes(plusOnes, 0, plusOneLimit) })
  }

  return (
    <View style={eventStyles.card}>
      {spotsLeft !== null && <Text testID="rsvp-spots-left" style={eventStyles.hint}>{spotsLeft}</Text>}
      {plusOneLimit > 0 && (
        <Stepper
          testID="rsvp-plus-ones" label="Plus Ones" count={stepPlusOnes(plusOnes, 0, plusOneLimit)}
          canDecrease={plusOnes > 0} canIncrease={plusOnes < plusOneLimit}
          onStep={(step) => setPlusOnes((current) => stepPlusOnes(current, step, plusOneLimit))}
        />
      )}
      <View testID="rsvp-bar" style={eventStyles.row}>
        {offeredRsvpGuestStatuses(event.rsvpOptions, { isTicketed: isTicketed(event) }).map((guestStatus) => {
          const isChosen = viewerGuestStatus === guestStatus || (guestStatus === 'Going' && viewerGuestStatus === 'Waitlisted')
          const { label, chosenColor } = rsvpButtonLook(event.rsvpOptions.rsvpButtonStyle, guestStatus)
          return (
            <Pressable
              key={guestStatus} testID={`rsvp-${guestStatus.toLowerCase().replace(/[^a-z]+/g, '-')}`}
              accessibilityRole="button" accessibilityState={{ selected: isChosen, disabled: isRsvping }} disabled={isRsvping}
              style={[eventStyles.rsvpButton, isChosen && { backgroundColor: chosenColor }, isRsvping && eventStyles.disabled]}
              onPress={() => choose(guestStatus)}
            >
              <Text style={[eventStyles.tabText, isChosen && eventStyles.tabTextSelected]}>{label}</Text>
            </Pressable>
          )
        })}
      </View>
      {viewerGuestStatus === 'Waitlisted' && (
        <Text testID="rsvp-waitlisted" style={eventStyles.hint}>You're on the Waitlist. We'll let you know if a spot opens up.</Text>
      )}
      <QuestionnaireSheet
        key={JSON.stringify(event.viewerAnswers)} guestStatus={answeringFor} questions={event.questionnaire.questions} answers={event.viewerAnswers}
        onClose={() => setAnsweringFor(undefined)}
        onRsvp={(answers) => {
          if (answeringFor !== undefined) onChoose({ guestStatus: answeringFor, plusOnes: stepPlusOnes(plusOnes, 0, plusOneLimit), answers })
          setAnsweringFor(undefined)
        }}
      />
    </View>
  )
}

/** A ticketed Event's Get tickets button, which opens the Get tickets modal and its mock checkout. */
function GetTickets({ event, onBought }: { event: EventPage, onBought: (event: EventPage) => void }) {
  const { authorizedFetch } = useSession()
  const [isOpen, setIsOpen] = useState(false)
  const [isBuying, setIsBuying] = useState(false)
  const [message, setMessage] = useState<string>()

  async function buy(request: TicketCheckoutRequest) {
    setIsBuying(true)
    const result = await checkOutTickets(API_URL, event.id, request, authorizedFetch)
    setIsBuying(false)
    if (!result.isOk) return setMessage(result.message)
    setIsOpen(false)
    onBought(result.event)
  }

  function open() {
    setMessage(undefined)
    setIsOpen(true)
  }

  return (
    <>
      <Pressable testID="get-tickets" accessibilityRole="button" style={eventStyles.primaryButton} onPress={open}>
        <Text style={eventStyles.primaryButtonText}>{getTicketsLabel(event)}</Text>
      </Pressable>
      {isOpen && (
        <GetTicketsModal event={event} isVisible={isOpen} isBuying={isBuying} message={message} onClose={() => setIsOpen(false)} onBuy={buy} />
      )}
    </>
  )
}

/** Under a location hidden until Going: that the viewer sees only the city, or, for the Host, that Guests do. */
function HiddenAddressHint({ event }: { event: EventPage }) {
  const hint = hiddenAddressHint(event)
  return hint === null ? null : <Text testID="event-page-hidden-address" style={eventStyles.hint}>{hint}</Text>
}

/** Guest counts per Guest Status and a stack of Going and Maybe Guests' avatars; tapping it opens the full Guest List. */
function GuestListPreviewCard({ preview, onOpen }: { preview: GuestListPreview, onOpen: () => void }) {
  return (
    <Pressable testID="guest-list-preview" accessibilityRole="button" style={eventStyles.card} onPress={onOpen}>
      {preview.guests.length > 0 && (
        <View style={eventStyles.avatarStack}>
          {preview.guests.map((guest, index) => (
            <View key={guest.id} accessibilityLabel={guest.displayName} style={[eventStyles.avatar, index > 0 && eventStyles.avatarOverlap]}>
              <Text style={eventStyles.avatarText}>{initialsOf(guest.displayName)}</Text>
            </View>
          ))}
        </View>
      )}
      <Text testID="guest-list-counts" style={eventStyles.detail}>{formatGuestCounts(preview.counts)}</Text>
    </Pressable>
  )
}

/** The Event's Cover and, for its Host or a Cohost, the button that opens the Cover picker. */
function EventPageCover({ cover, canChangeCover, onPick }: { cover: Cover | null, canChangeCover: boolean, onPick: (cover: PickedCover) => void }) {
  const [isPickingCover, setIsPickingCover] = useState(false)
  return (
    <>
      <CoverImage testID="event-page-cover" cover={cover} />
      {canChangeCover && (
        <>
          <Pressable testID="event-page-change-cover" accessibilityRole="button" style={eventStyles.secondaryButton} onPress={() => setIsPickingCover(true)}>
            <Text style={eventStyles.secondaryButtonText}>{cover === null ? 'Add a cover' : 'Change cover'}</Text>
          </Pressable>
          <CoverPicker isVisible={isPickingCover} onClose={() => setIsPickingCover(false)} onPick={onPick} />
        </>
      )}
    </>
  )
}

function PublishButton({ isPublishing, onPress }: { isPublishing: boolean, onPress: () => void }) {
  return (
    <Pressable
      testID="event-page-publish" accessibilityRole="button" disabled={isPublishing}
      style={[eventStyles.primaryButton, isPublishing && eventStyles.disabled]} onPress={onPress}
    >
      <Text style={eventStyles.primaryButtonText}>Publish</Text>
    </Pressable>
  )
}
