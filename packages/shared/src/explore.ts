import { z } from 'zod'
import { searchEventResultSchema } from './search.ts'

/** A City Explore can be switched to. */
export const citySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  latitude: z.number(),
  longitude: z.number(),
})

export type City = z.infer<typeof citySchema>

/** `GET /explore/cities`: the seeded Cities, by name. */
export const citiesSchema = z.object({ cities: z.array(citySchema) })

export type Cities = z.infer<typeof citiesSchema>

/** `GET /explore?cityId=` for a City, or `?latitude=&longitude=` for Near me, which shows the City nearest the device. */
export const exploreQuerySchema = z.union([
  z.object({ cityId: z.uuid() }),
  z.object({ latitude: z.coerce.number().min(-90).max(90), longitude: z.coerce.number().min(-180).max(180) }),
])

export type ExploreQuery = z.infer<typeof exploreQuerySchema>

/** A Collection with the upcoming Public Events its rule picks, soonest first. */
export const exploreCollectionSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  events: z.array(searchEventResultSchema),
})

export type ExploreCollection = z.infer<typeof exploreCollectionSchema>

/**
 * The carousels Explore shows for one City: its Collections that have Events, and Trending, the City's upcoming Public Events
 * ranked by RSVPs and Interested stars of the last 7 days, most first.
 */
export const exploreCarouselsSchema = z.object({
  city: citySchema,
  collections: z.array(exploreCollectionSchema),
  trending: z.array(searchEventResultSchema),
})

export type ExploreCarousels = z.infer<typeof exploreCarouselsSchema>
