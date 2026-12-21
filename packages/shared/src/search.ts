import { z } from 'zod'
import { eventSchema } from './events.ts'

export const SEARCH_TABS = ['All', 'Events', 'People'] as const

export type SearchTab = (typeof SEARCH_TABS)[number]

/** `GET /search?q=&tab=`: the text searched and the tab to fill; the tab is All when left out. */
export const searchQuerySchema = z.object({
  q: z.string().trim().min(1),
  tab: z.enum(SEARCH_TABS).default('All'),
})

export type SearchQuery = z.infer<typeof searchQuerySchema>

/** An Event in the results of a Search, with whether the viewer starred it Interested. */
export const searchEventResultSchema = z.object({
  event: eventSchema,
  viewerIsInterested: z.boolean(),
})

export type SearchEventResult = z.infer<typeof searchEventResultSchema>

/** A User in the results of a Search. */
export const searchUserResultSchema = z.object({
  id: z.uuid(),
  displayName: z.string(),
  avatarUrl: z.string().nullable(),
  /** Whether the User is one of the viewer's Mutuals. */
  isMutual: z.boolean(),
  /** Whether the viewer Follows the User. */
  viewerFollows: z.boolean(),
})

export type SearchUserResult = z.infer<typeof searchUserResultSchema>

/**
 * The results of a search. `events` holds Public Events only and is empty on the People tab; `people` holds
 * any User, Mutuals first, and is empty on the Events tab. Blocked Users and Private Events never appear.
 */
export const searchResultsSchema = z.object({
  events: z.array(searchEventResultSchema),
  people: z.array(searchUserResultSchema),
})

export type SearchResults = z.infer<typeof searchResultsSchema>
