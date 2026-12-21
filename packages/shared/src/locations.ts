import { z } from 'zod'

/** A point on the globe, in degrees. */
export const locationCoordinatesSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
})

export type LocationCoordinates = z.infer<typeof locationCoordinatesSchema>

/** The fewest characters a Host types before the editor asks for Location Suggestions. */
export const LOCATION_SEARCH_MIN_LENGTH = 3

/** `GET /location-suggestions?query=`: what the Host typed as the Event's location. */
export const locationSuggestionsQuerySchema = z.object({
  query: z.string().trim().min(LOCATION_SEARCH_MIN_LENGTH, { error: `Type at least ${LOCATION_SEARCH_MIN_LENGTH} characters` }),
})

export type LocationSuggestionsQuery = z.infer<typeof locationSuggestionsQuerySchema>

/** A match OpenStreetMap (Nominatim) finds for what a Host typed: its label, coordinates and city. */
export const locationSuggestionSchema = locationCoordinatesSchema.extend({
  label: z.string(),
  /** The city, town or village the place lies in; `null` when Nominatim names none. */
  city: z.string().nullable(),
})

export type LocationSuggestion = z.infer<typeof locationSuggestionSchema>

/** `GET /location-suggestions`: the Location Suggestions, best match first. */
export const locationSuggestionsResponseSchema = z.object({
  suggestions: z.array(locationSuggestionSchema),
})

export type LocationSuggestionsResponse = z.infer<typeof locationSuggestionsResponseSchema>
