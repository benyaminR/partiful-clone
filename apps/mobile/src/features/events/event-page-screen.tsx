import { RSVP_GUEST_STATUSES, formatEventTime, type Cover, type EventPage, type GuestListPreview, type RsvpRequest } from '@partiful-clone/shared'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { savePickedCover, type PickedCover } from '@/features/covers/picked-cover'
import { CoverImage } from '@/features/covers/cover-image'
import { CoverPicker } from '@/features/covers/cover-picker'
import { API_URL } from '@/features/health/api-url'
import { EffectOverlay } from './effect-overlay'
import { publishEvent, rsvp } from './event-api'
import { EventHeader } from './event-header'
import { eventStyles } from './event-styles'
import { formatGuestCounts, initialsOf } from './guest-list-preview'
import { EventShareButtons } from './event-share-buttons'
import { HostActionBar } from './host-action-bar'
import { rsvpStatusNote } from './rsvp-status-note'
import { ThemeBackground } from './theme-background'
import { useEvent } from './use-event'

/**
 * The Event page: title, date/time with timezone, location, description, Custom Fields, Event Sections, Host, guest list preview
 * and the Event's link with Copy link and Share, drawn in the Event's Title Font and Theme under its
 * Effect, the same for every viewer. Its Host and Cohosts get the Host Action Bar; the Host can
 * publish a Draft here; anyone can RSVP to a Published Event. A Cancelled Event shows a Cancelled banner.
 */
export function EventPageScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { authorizedFetch } = useSession()
  const { event, setEvent, message, setMessage } = useEvent(id)
  const [isPublishing, setIsPublishing] = useState(false)
  const [isRsvping, setIsRsvping] = useState(false)

  async function publish() {
    setIsPublishing(true)
    const result = await publishEvent(API_URL, id, authorizedFetch)
    setIsPublishing(false)
    if (result.isOk) setEvent((page) => page === undefined ? undefined : { ...page, ...result.event })
    else setMessage(result.message)
  }

  async function chooseGuestStatus(guestStatus: RsvpRequest['guestStatus']) {
    setIsRsvping(true)
    const result = await rsvp(API_URL, id, guestStatus, authorizedFetch)
    setIsRsvping(false)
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
        <EventPageCover cover={event.cover} isHost={event.viewerRole === 'Host'} onPick={changeCover} />
        <EventDetails event={event} />
        <GuestListPreviewCard preview={event.guestListPreview} />
        <EventPageRsvp
          acceptsRsvps={event.acceptsRsvps} viewerGuestStatus={event.viewerGuestStatus} isRsvping={isRsvping} onChoose={chooseGuestStatus}
        />
        {message !== undefined && <Text testID="event-page-message" style={eventStyles.error}>{message}</Text>}
        {event.viewerRole === 'Host' && event.status === 'Draft' && (
          <PublishButton isPublishing={isPublishing} onPress={publish} />
        )}
        {event.status === 'Published' && (
          <View style={eventStyles.linkBox}>
            <Text style={eventStyles.label}>Event link</Text>
            <Text testID="event-page-link" selectable style={eventStyles.detail}>{event.link}</Text>
            <EventShareButtons event={event} />
          </View>
        )}
      </ScrollView>
      <EffectOverlay effect={event.effect} />
      <HostActionBar event={event} onCancel={(cancelled) => setEvent((page) => page === undefined ? undefined : { ...page, ...cancelled, acceptsRsvps: false })} />
    </ThemeBackground>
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

/** The Event's Draft badge, title, date/time, location, Host, description, Custom Fields and Event Sections. */
function EventDetails({ event }: { event: EventPage }) {
  return (
    <>
        {event.status === 'Draft' && (
          <View testID="event-status" style={eventStyles.badge}><Text style={eventStyles.badgeText}>{event.status}</Text></View>
        )}
        <EventHeader
          title={event.title} titleFont={event.titleFont} theme={event.theme} time={formatEventTime(event)}
          locationText={event.locationText} hostLine={`Hosted by ${event.host.displayName}`} description={event.description}
          customFields={event.customFields} sections={event.sections}
        />
    </>
  )
}

/** The RSVP bar, hidden from a Declined Guest and when the Event accepts no RSVPs, and the note for a Pending or Declined Guest. */
function EventPageRsvp({ acceptsRsvps, viewerGuestStatus, isRsvping, onChoose }: {
  acceptsRsvps: boolean
  viewerGuestStatus: EventPage['viewerGuestStatus']
  isRsvping: boolean
  onChoose: (guestStatus: RsvpRequest['guestStatus']) => void
}) {
  return (
    <>
      {acceptsRsvps && viewerGuestStatus !== 'Declined' && (
        <RsvpBar viewerGuestStatus={viewerGuestStatus} isRsvping={isRsvping} onChoose={onChoose} />
      )}
      {rsvpStatusNote(viewerGuestStatus) !== undefined && (
        <Text testID="event-page-rsvp-status" style={eventStyles.hint}>{rsvpStatusNote(viewerGuestStatus)}</Text>
      )}
    </>
  )
}

/** Going / Maybe / Can't Go, with the viewer's current choice selected. */
function RsvpBar({ viewerGuestStatus, isRsvping, onChoose }: {
  viewerGuestStatus: EventPage['viewerGuestStatus']
  isRsvping: boolean
  onChoose: (guestStatus: RsvpRequest['guestStatus']) => void
}) {
  return (
    <View testID="rsvp-bar" style={eventStyles.row}>
      {RSVP_GUEST_STATUSES.map((guestStatus) => {
        const isChosen = viewerGuestStatus === guestStatus
        return (
          <Pressable
            key={guestStatus} testID={`rsvp-${guestStatus.toLowerCase().replace(/[^a-z]+/g, '-')}`}
            accessibilityRole="button" accessibilityState={{ selected: isChosen, disabled: isRsvping }} disabled={isRsvping}
            style={[eventStyles.rsvpButton, isChosen && eventStyles.tabSelected, isRsvping && eventStyles.disabled]}
            onPress={() => onChoose(guestStatus)}
          >
            <Text style={[eventStyles.tabText, isChosen && eventStyles.tabTextSelected]}>{guestStatus}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** Guest counts per Guest Status and a stack of Going and Maybe Guests' avatars. */
function GuestListPreviewCard({ preview }: { preview: GuestListPreview }) {
  return (
    <View testID="guest-list-preview" style={eventStyles.card}>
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
    </View>
  )
}

/** The Event's Cover and, for its Host, the button that opens the Cover picker. */
function EventPageCover({ cover, isHost, onPick }: { cover: Cover | null, isHost: boolean, onPick: (cover: PickedCover) => void }) {
  const [isPickingCover, setIsPickingCover] = useState(false)
  return (
    <>
      <CoverImage testID="event-page-cover" cover={cover} />
      {isHost && (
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
