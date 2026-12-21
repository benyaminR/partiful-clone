import { CALENDAR_FILTERS, type CalendarFilter } from '@partiful-clone/shared'
import { router, useFocusEffect } from 'expo-router'
import { useCallback, useState } from 'react'
import { Pressable, ScrollView, Text, View } from 'react-native'
import { useSession } from '@/features/auth/session-provider'
import { CoverImage } from '@/features/covers/cover-image'
import { eventTimeLabel } from '@/features/events/date-poll-input'
import { setInterested } from '@/features/events/event-api'
import { eventStyles } from '@/features/events/event-styles'
import { useExplore } from '@/features/explore/use-explore'
import { API_URL } from '@/features/health/api-url'
import type { CalendarEntry, SearchEventResult } from '@partiful-clone/shared'
import { fetchCalendar, fetchEventsOnDay } from './calendar-api'
import { dayOfEvent, filterEntries, groupByDay, monthGrid, monthOf, monthRange, shiftMonth, type CalendarMonth } from './calendar-view'

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const todayDate = () => new Date().toLocaleDateString('en-CA')

/**
 * The Calendar tab: a month grid with the Cover of the Events on each day, a Today shortcut, a month/list toggle and the Going,
 * Hosting, Interested and Invites filters. A selected day shows Your events with + Add (the editor, starting on that date) and
 * Events on this day: the Public Events of the Explore City, each with an Interested star.
 */
export function CalendarScreen() {
  const { authorizedFetch } = useSession()
  const { location, carousels } = useExplore()
  const [month, setMonth] = useState<CalendarMonth>(() => monthOf(todayDate()))
  const [selectedDate, setSelectedDate] = useState(todayDate)
  const [isList, setIsList] = useState(false)
  const [active, setActive] = useState<CalendarFilter[]>([])
  const [entries, setEntries] = useState<CalendarEntry[]>([])
  const [onDay, setOnDay] = useState<SearchEventResult[]>([])
  const [message, setMessage] = useState<string>()
  const cityId = location?.kind === 'city' ? location.cityId : carousels?.city.id

  useFocusEffect(useCallback(() => {
    let isFocused = true
    const { from, to } = monthRange(month)
    void fetchCalendar(API_URL, from, to, authorizedFetch).then((result) => {
      if (!isFocused) return
      if (result.isOk) {
        setEntries(result.entries)
        setMessage(undefined)
      } else {
        setMessage(result.message)
      }
    })
    return () => { isFocused = false }
  }, [authorizedFetch, month]))

  useFocusEffect(useCallback(() => {
    if (cityId === undefined) return undefined
    let isFocused = true
    void fetchEventsOnDay(API_URL, selectedDate, cityId, authorizedFetch).then((result) => {
      if (isFocused) setOnDay(result.isOk ? result.events : [])
    })
    return () => { isFocused = false }
  }, [authorizedFetch, cityId, selectedDate]))

  const shown = filterEntries(entries, active)
  const yours = shown.filter(({ event }) => dayOfEvent(event) === selectedDate)

  function goToday() {
    setMonth(monthOf(todayDate()))
    setSelectedDate(todayDate())
  }

  async function toggleInterested({ event, viewerIsInterested }: SearchEventResult) {
    const result = await setInterested(API_URL, event.id, !viewerIsInterested, authorizedFetch)
    if (result.isOk) setOnDay((current) => current.map((item) => item.event.id === event.id ? { ...item, viewerIsInterested: !viewerIsInterested } : item))
  }

  return (
    <ScrollView contentContainerStyle={eventStyles.scroll}>
      <Text style={eventStyles.title}>Calendar</Text>
      <View style={eventStyles.tabs}>
        {CALENDAR_FILTERS.map((filter) => {
          const isOn = active.includes(filter)
          return (
            <Pressable
              key={filter} testID={`calendar-filter-${filter}`} accessibilityRole="button" accessibilityState={{ selected: isOn }}
              style={[eventStyles.tab, isOn && eventStyles.tabSelected]}
              onPress={() => setActive((current) => isOn ? current.filter((item) => item !== filter) : [...current, filter])}
            >
              <Text style={[eventStyles.tabText, isOn && eventStyles.tabTextSelected]}>{filter}</Text>
            </Pressable>
          )
        })}
      </View>
      <View style={eventStyles.tabs}>
        <Pressable testID="calendar-today" accessibilityRole="button" style={eventStyles.tab} onPress={goToday}>
          <Text style={eventStyles.tabText}>Today</Text>
        </Pressable>
        <Pressable testID="calendar-toggle-view" accessibilityRole="button" style={eventStyles.tab} onPress={() => setIsList((current) => !current)}>
          <Text style={eventStyles.tabText}>{isList ? 'Month' : 'List'}</Text>
        </Pressable>
      </View>
      {message !== undefined && <Text style={eventStyles.error}>{message}</Text>}

      {isList
        ? <ListView entries={shown} />
        : (
          <>
            <View style={eventStyles.tabs}>
              <Pressable testID="calendar-previous-month" accessibilityRole="button" accessibilityLabel="Previous month" style={eventStyles.tab} onPress={() => setMonth(shiftMonth(month, -1))}>
                <Text style={eventStyles.tabText}>‹</Text>
              </Pressable>
              <Text testID="calendar-month" style={eventStyles.cardTitle}>{MONTH_NAMES[month.month - 1]} {month.year}</Text>
              <Pressable testID="calendar-next-month" accessibilityRole="button" accessibilityLabel="Next month" style={eventStyles.tab} onPress={() => setMonth(shiftMonth(month, 1))}>
                <Text style={eventStyles.tabText}>›</Text>
              </Pressable>
            </View>
            <MonthGrid month={month} entries={shown} selectedDate={selectedDate} onSelect={setSelectedDate} />
          </>
        )}

      <Text style={eventStyles.cardTitle}>{selectedDate}</Text>
      <View style={eventStyles.row}>
        <Text style={eventStyles.cardTitle}>Your events</Text>
        <Pressable
          testID="calendar-add" accessibilityRole="button" style={eventStyles.secondaryButton}
          onPress={() => router.push({ pathname: '/create', params: { date: selectedDate } })}
        >
          <Text style={eventStyles.secondaryButtonText}>+ Add</Text>
        </Pressable>
      </View>
      {yours.length === 0 && <Text style={eventStyles.hint}>Nothing on this day.</Text>}
      {yours.map(({ event }) => <EventRow key={event.id} testID={`calendar-your-event-${event.id}`} event={event} />)}

      <Text style={eventStyles.cardTitle}>Events on this day</Text>
      {onDay.length === 0 && <Text style={eventStyles.hint}>No Public Events in your Explore city on this day.</Text>}
      {onDay.map((result) => (
        <View key={result.event.id} style={eventStyles.row}>
          <EventRow testID={`calendar-day-event-${result.event.id}`} event={result.event} />
          <Pressable
            testID={`calendar-interested-${result.event.id}`} accessibilityRole="button" accessibilityState={{ selected: result.viewerIsInterested }}
            accessibilityLabel={result.viewerIsInterested ? 'Interested' : 'Not interested'} onPress={() => void toggleInterested(result)}
          >
            <Text style={eventStyles.cardTitle}>{result.viewerIsInterested ? '★' : '☆'}</Text>
          </Pressable>
        </View>
      ))}
    </ScrollView>
  )
}

function MonthGrid({ month, entries, selectedDate, onSelect }: {
  month: CalendarMonth, entries: CalendarEntry[], selectedDate: string, onSelect: (date: string) => void
}) {
  return (
    <View testID="calendar-grid">
      <View style={eventStyles.row}>
        {WEEKDAYS.map((weekday, index) => <Text key={index} style={[eventStyles.hint, { flex: 1, textAlign: 'center' }]}>{weekday}</Text>)}
      </View>
      {monthGrid(month).map((week) => (
        <View key={week[0]!.date} style={eventStyles.row}>
          {week.map(({ date, isInMonth }) => {
            const first = entries.find(({ event }) => dayOfEvent(event) === date)
            return (
              <Pressable
                key={date} testID={`calendar-day-${date}`} accessibilityRole="button" accessibilityState={{ selected: date === selectedDate }}
                style={[{ flex: 1, alignItems: 'center', padding: 2, opacity: isInMonth ? 1 : 0.4 }, date === selectedDate && eventStyles.tabSelected]}
                onPress={() => onSelect(date)}
              >
                <Text style={eventStyles.tabText}>{Number(date.slice(8))}</Text>
                {first !== undefined && <CoverImage testID={`calendar-cover-${date}`} cover={first.event.cover} style={{ width: 32, height: 32 }} />}
              </Pressable>
            )
          })}
        </View>
      ))}
    </View>
  )
}

/** The list view: the filtered Events, day by day. */
function ListView({ entries }: { entries: CalendarEntry[] }) {
  const days = groupByDay(entries)
  return (
    <View testID="calendar-list">
      {days.length === 0 && <Text style={eventStyles.hint}>No Events this month.</Text>}
      {days.map(({ date, entries: dayEntries }) => (
        <View key={date}>
          <Text style={eventStyles.cardTitle}>{date}</Text>
          {dayEntries.map(({ event }) => <EventRow key={event.id} testID={`calendar-list-event-${event.id}`} event={event} />)}
        </View>
      ))}
    </View>
  )
}

function EventRow({ testID, event }: { testID: string, event: CalendarEntry['event'] }) {
  return (
    <Pressable testID={testID} accessibilityRole="button" style={[eventStyles.card, eventStyles.cardRow]} onPress={() => router.push(`/e/${event.id}`)}>
      <CoverImage testID={`${testID}-cover`} cover={event.cover} style={eventStyles.cardCover} />
      <View style={eventStyles.cardDetails}>
        <Text style={eventStyles.cardTitle}>{event.title}</Text>
        <Text style={eventStyles.hint}>{eventTimeLabel(event)}</Text>
      </View>
    </Pressable>
  )
}
