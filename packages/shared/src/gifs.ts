import { z } from 'zod'

/** The most characters a GIF search may have. */
export const MAX_GIF_SEARCH_LENGTH = 50

/** `GET /gifs?query=`: what the User typed in the GIF picker; no search asks for trending GIFs. */
export const gifSearchQuerySchema = z.object({
  query: z.string().trim().max(MAX_GIF_SEARCH_LENGTH, { error: `A search is at most ${MAX_GIF_SEARCH_LENGTH} characters` }).default(''),
})

export type GifSearchQuery = z.input<typeof gifSearchQuerySchema>

/** A GIF from Giphy: its full image, a smaller preview for the picker's grid, and the preview's size in pixels. */
export const gifSchema = z.object({
  id: z.string(),
  url: z.url(),
  previewUrl: z.url(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
})

export type Gif = z.infer<typeof gifSchema>

/** `GET /gifs`: the GIFs matching the search, best match first. */
export const gifSearchResponseSchema = z.object({
  gifs: z.array(gifSchema),
})

export type GifSearchResponse = z.infer<typeof gifSearchResponseSchema>

/** `GET /gifs/picker`: whether the GIF picker is shown. It is hidden when the API has no Giphy key. */
export const gifPickerSchema = z.object({
  isAvailable: z.boolean(),
})

export type GifPicker = z.infer<typeof gifPickerSchema>

/** A GIF's id on Giphy, as a Comment or a Cover names it. */
export const gifIdSchema = z.string().regex(/^[A-Za-z0-9]{1,64}$/, { error: 'Pick a GIF from the GIF picker' })

/** Where Giphy serves the GIF with `gifId`. */
export const giphyGifUrl = (gifId: string): string => `https://media.giphy.com/media/${gifId}/giphy.gif`
