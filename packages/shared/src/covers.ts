import { z } from 'zod'

/** The category tabs of the Poster library, in the order the Cover picker shows them. */
export const POSTER_CATEGORIES = [
  'Trending', 'Birthday', 'Thanksgiving', 'Holiday', 'Dinner Party', 'Game Night', 'Outdoors', 'Nightlife', 'Celebration',
] as const

export type PosterCategory = typeof POSTER_CATEGORIES[number]

/** An original poster bundled with the app that a Host can pick as their Event's Cover. */
export interface Poster {
  id: string
  title: string
  categories: readonly PosterCategory[]
}

const poster = (id: string, title: string, ...categories: PosterCategory[]): Poster => ({ id, title, categories })

/** The bundled Poster library: original artwork made for this app, never Partiful's. */
export const POSTERS = [
  poster('birthday-balloons', 'Balloons', 'Birthday', 'Trending'),
  poster('birthday-confetti', 'Confetti', 'Birthday', 'Celebration'),
  poster('birthday-candles', 'Candles', 'Birthday'),
  poster('birthday-sprinkles', 'Sprinkles', 'Birthday', 'Trending'),
  poster('birthday-streamers', 'Streamers', 'Birthday'),
  poster('birthday-pastel', 'Pastel party', 'Birthday'),
  poster('thanksgiving-harvest', 'Harvest', 'Thanksgiving', 'Trending'),
  poster('thanksgiving-leaves', 'Falling leaves', 'Thanksgiving'),
  poster('thanksgiving-table', 'Long table', 'Thanksgiving', 'Dinner Party'),
  poster('thanksgiving-pumpkin', 'Pumpkin patch', 'Thanksgiving'),
  poster('thanksgiving-friendsgiving', 'Friendsgiving', 'Thanksgiving'),
  poster('holiday-snowfall', 'Snowfall', 'Holiday', 'Trending'),
  poster('holiday-ornaments', 'Ornaments', 'Holiday'),
  poster('holiday-pine', 'Pine forest', 'Holiday', 'Outdoors'),
  poster('holiday-tinsel', 'Tinsel', 'Holiday'),
  poster('holiday-new-year', 'New Year sparkle', 'Holiday', 'Nightlife', 'Trending'),
  poster('holiday-candy-stripe', 'Candy stripe', 'Holiday'),
  poster('dinner-candlelight', 'Candlelight', 'Dinner Party'),
  poster('dinner-checkered', 'Checkered cloth', 'Dinner Party'),
  poster('dinner-citrus', 'Citrus', 'Dinner Party', 'Trending'),
  poster('dinner-wine', 'Wine night', 'Dinner Party', 'Nightlife'),
  poster('game-night-dice', 'Dice', 'Game Night'),
  poster('game-night-cards', 'Card table', 'Game Night'),
  poster('game-night-arcade', 'Arcade', 'Game Night', 'Trending'),
  poster('game-night-trivia', 'Trivia', 'Game Night'),
  poster('game-night-chess', 'Checkmate', 'Game Night'),
  poster('outdoors-sunset', 'Sunset', 'Outdoors', 'Trending'),
  poster('outdoors-picnic', 'Picnic', 'Outdoors'),
  poster('outdoors-beach', 'Beach day', 'Outdoors'),
  poster('outdoors-campfire', 'Campfire', 'Outdoors'),
  poster('outdoors-mountains', 'Mountains', 'Outdoors'),
  poster('nightlife-disco', 'Disco', 'Nightlife', 'Celebration'),
  poster('nightlife-neon', 'Neon', 'Nightlife'),
  poster('nightlife-karaoke', 'Karaoke', 'Nightlife'),
  poster('nightlife-dance-floor', 'Dance floor', 'Nightlife'),
  poster('celebration-champagne', 'Champagne', 'Celebration'),
  poster('celebration-wedding', 'Wedding', 'Celebration'),
  poster('celebration-baby-shower', 'Baby shower', 'Celebration'),
  poster('celebration-graduation', 'Graduation', 'Celebration'),
  poster('celebration-housewarming', 'Housewarming', 'Celebration'),
] as const satisfies readonly Poster[]

export type PosterId = typeof POSTERS[number]['id']

const POSTER_IDS = POSTERS.map((each) => each.id) as [PosterId, ...PosterId[]]

const posterIdSchema = z.enum(POSTER_IDS, { error: 'Pick a Poster from the library' })

/** `PUT /events/:id/cover`: make a Poster from the library the Event's Cover. */
export const choosePosterRequestSchema = z.object({ posterId: posterIdSchema })

export type ChoosePosterRequest = z.infer<typeof choosePosterRequestSchema>

/** An Event's Cover: a Poster from the library, or an image its Host uploaded, served from `url` on the API. */
export const coverSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('Poster'), posterId: posterIdSchema }),
  z.object({ kind: z.literal('Upload'), url: z.string() }),
])

export type Cover = z.infer<typeof coverSchema>
