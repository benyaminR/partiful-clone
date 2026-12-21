import type { EventPage } from '@partiful-clone/shared'
import { router } from 'expo-router'
import { useState } from 'react'
import { Pressable, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { API_URL } from '@/features/health/api-url'
import { followUser, unfollowUser } from '@/features/profile/user-profile-api'
import { setInterested, setPersonalReminder } from './event-api'
import { eventStyles } from './event-styles'
import { offersRemindMe } from './remind-me'
import { timezonePills } from './timezone-pills'

/** Whether the Event page shows the Public Event extras: timezone pills, Interested, Remind me and the Host card. */
export const isPublishedPublic = (event: EventPage): boolean => event.status === 'Published' && event.visibility === 'Public'

export const deviceTimezone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone

/** The timezone switcher pills: the Event's zone and the viewer's, picking which one its date and time show in. */
export function TimezonePills({ event, shownTimezone, onPick }: { event: EventPage, shownTimezone: string, onPick: (timezone: string) => void }) {
  if (event.isDateTbd) return null
  return (
    <View testID="timezone-pills" style={eventStyles.tabs}>
      {timezonePills(event, deviceTimezone()).map(({ timezone, label }, index) => {
        const isSelected = timezone === shownTimezone
        return (
          <Pressable
            key={timezone} testID={index === 0 ? 'timezone-pill-event' : 'timezone-pill-viewer'}
            accessibilityRole="tab" accessibilityState={{ selected: isSelected }}
            style={[eventStyles.tab, isSelected && eventStyles.tabSelected]} onPress={() => onPick(timezone)}
          >
            <Text style={[eventStyles.tabText, isSelected && eventStyles.tabTextSelected]}>{label}</Text>
          </Pressable>
        )
      })}
    </View>
  )
}

/** The Interested star and, while the Event has not started, Remind me. Neither is a Guest Status. */
export function InterestedAndRemindMe({ event, onChange }: { event: EventPage, onChange: (event: EventPage) => void }) {
  const { authorizedFetch } = useSession()
  const [isUpdating, setIsUpdating] = useState(false)
  const [message, setMessage] = useState<string>()

  async function update(request: () => ReturnType<typeof setInterested>) {
    setIsUpdating(true)
    const result = await request()
    setIsUpdating(false)
    if (result.isOk) {
      onChange(result.event)
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  return (
    <View style={eventStyles.card}>
      <View style={eventStyles.row}>
        <ToggleButton
          testID="event-page-interested" label={event.viewerIsInterested ? '★ Interested' : '☆ Interested'}
          isOn={event.viewerIsInterested} isUpdating={isUpdating}
          onPress={() => update(() => setInterested(API_URL, event.id, !event.viewerIsInterested, authorizedFetch))}
        />
        {(event.viewerHasPersonalReminder || offersRemindMe(event, new Date())) && (
          <ToggleButton
            testID="event-page-remind-me" label={event.viewerHasPersonalReminder ? 'Reminder set' : 'Remind me'}
            isOn={event.viewerHasPersonalReminder} isUpdating={isUpdating}
            onPress={() => update(() => setPersonalReminder(API_URL, event.id, !event.viewerHasPersonalReminder, authorizedFetch))}
          />
        )}
      </View>
      {message !== undefined && <Text testID="event-page-extras-message" style={eventStyles.error}>{message}</Text>}
    </View>
  )
}

function ToggleButton({ testID, label, isOn, isUpdating, onPress }: {
  testID: string
  label: string
  isOn: boolean
  isUpdating: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      testID={testID} accessibilityRole="button" accessibilityState={{ selected: isOn, busy: isUpdating }} disabled={isUpdating}
      style={[isOn ? eventStyles.primaryButton : eventStyles.secondaryButton, eventStyles.shareButton]} onPress={onPress}
    >
      <Text style={isOn ? eventStyles.primaryButtonText : eventStyles.secondaryButtonText}>{label}</Text>
    </Pressable>
  )
}

/** The Host card: the Host's name, opening their profile, and Follow / Following unless the viewer is the Host. */
export function HostCard({ event, onChange }: { event: EventPage, onChange: (event: EventPage) => void }) {
  const { authorizedFetch } = useSession()
  const [isUpdating, setIsUpdating] = useState(false)
  const [message, setMessage] = useState<string>()

  async function toggleFollow() {
    setIsUpdating(true)
    const result = await (event.viewerFollowsHost ? unfollowUser : followUser)(API_URL, event.host.id, authorizedFetch)
    setIsUpdating(false)
    if (result.isOk) {
      onChange({ ...event, viewerFollowsHost: result.profile.viewerFollows })
      setMessage(undefined)
    } else {
      setMessage(result.message)
    }
  }

  return (
    <View testID="event-page-host-card" style={eventStyles.card}>
      <View style={eventStyles.cardRow}>
        <Pressable accessibilityRole="link" style={eventStyles.cardDetails} onPress={() => router.push(`/u/${event.host.id}`)}>
          <Text style={eventStyles.label}>Host</Text>
          <Text style={eventStyles.cardTitle}>{event.host.displayName}</Text>
        </Pressable>
        {event.viewerRole !== 'Host' && (
          <ToggleButton
            testID="event-page-host-follow" label={event.viewerFollowsHost ? 'Following' : 'Follow'}
            isOn={event.viewerFollowsHost} isUpdating={isUpdating} onPress={toggleFollow}
          />
        )}
      </View>
      {message !== undefined && <Text style={eventStyles.error}>{message}</Text>}
    </View>
  )
}
