import type { Event } from '@partiful-clone/shared'

/** A section of the Event Settings menu, the hub of an Event's host settings. */
export type EventSettingsSection =
  | 'Manage Hosts'
  | 'RSVP Options'
  | 'Chip In'
  | 'Questionnaire'
  | 'Audience/Privacy'
  | 'Display & Privacy'
  | 'Community'
  | 'Photo Album'
  | 'Auto-Reminders'
  | 'Tickets'
  | 'Help/Support'

/** Every section in menu order, and whether it is built yet. The Unit that builds a section flips it on. */
const SECTIONS: readonly { section: EventSettingsSection, isBuilt: boolean }[] = [
  { section: 'Manage Hosts', isBuilt: true },
  { section: 'RSVP Options', isBuilt: true },
  { section: 'Chip In', isBuilt: true },
  { section: 'Questionnaire', isBuilt: true },
  { section: 'Audience/Privacy', isBuilt: true },
  { section: 'Display & Privacy', isBuilt: true },
  { section: 'Community', isBuilt: true },
  { section: 'Photo Album', isBuilt: true },
  { section: 'Auto-Reminders', isBuilt: true },
  { section: 'Tickets', isBuilt: true },
  { section: 'Help/Support', isBuilt: true },
]

/** The Event Settings menu sections the viewer gets: the built ones for a Host or Cohost, none for anyone else. */
export function eventSettingsSections({ viewerRole }: Pick<Event, 'viewerRole'>): EventSettingsSection[] {
  if (viewerRole === null) return []
  return SECTIONS.filter(({ isBuilt }) => isBuilt).map(({ section }) => section)
}
