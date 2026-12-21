import { apiErrorSchema, cardSchema, cardsSchema, type Card, type CreateCardRequest } from '@partiful-clone/shared'
import type { PickedCover } from '@/features/covers/picked-cover'

/** What the API made of a request: the answer, or a message to show. */
export type CardApiResult<Answer> = ({ isOk: true } & Answer) | { isOk: false, message: string }

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

const JSON_HEADERS = { 'content-type': 'application/json' }

/** Creates the signed-in User's Card. `fetcher` must prove the signed-in User (see `createAuthorizedFetch`). */
export const createCard = (apiUrl: string, request: CreateCardRequest, fetcher: typeof fetch): Promise<CardApiResult<{ card: Card }>> =>
  requestCard(fetcher, `${apiUrl}/cards`, { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(request) })

/** The Card a Card Link opens. */
export const fetchCard = (apiUrl: string, cardId: string, fetcher: typeof fetch): Promise<CardApiResult<{ card: Card }>> =>
  requestCard(fetcher, `${apiUrl}/cards/${cardId}`, { method: 'GET' })

/** Your Cards, newest first. */
export async function fetchYourCards(apiUrl: string, fetcher: typeof fetch): Promise<CardApiResult<{ cards: Card[] }>> {
  const result = await requestJson(fetcher, `${apiUrl}/me/cards`, { method: 'GET' })
  if (!result.isOk) return result
  const parsed = cardsSchema.safeParse(result.json)
  return parsed.success ? { isOk: true, cards: parsed.data.cards } : { isOk: false, message: UNEXPECTED }
}

/** Makes the Cover picked in the Cover picker the Card's Cover. `readFile` reads a picked image's local file. */
export async function saveCardCover(
  apiUrl: string, cardId: string, cover: PickedCover, fetcher: typeof fetch, readFile: typeof fetch = fetch,
): Promise<CardApiResult<{ card: Card }>> {
  const url = `${apiUrl}/cards/${cardId}/cover`
  if (cover.kind === 'Poster') return requestCard(fetcher, url, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ posterId: cover.posterId }) })
  if (cover.kind === 'Gif') return requestCard(fetcher, `${url}/gif`, { method: 'PUT', headers: JSON_HEADERS, body: JSON.stringify({ gifId: cover.gifId }) })
  let bytes: Blob
  try {
    bytes = await (await readFile(cover.image.uri)).blob()
  } catch {
    return { isOk: false, message: UNEXPECTED }
  }
  return requestCard(fetcher, `${url}/upload`, { method: 'PUT', headers: { 'content-type': cover.image.mimeType ?? 'image/jpeg' }, body: bytes })
}

async function requestCard(fetcher: typeof fetch, url: string, init: RequestInit): Promise<CardApiResult<{ card: Card }>> {
  const result = await requestJson(fetcher, url, init)
  if (!result.isOk) return result
  const card = cardSchema.safeParse(result.json)
  return card.success ? { isOk: true, card: card.data } : { isOk: false, message: UNEXPECTED }
}

async function requestJson(fetcher: typeof fetch, url: string, init: RequestInit): Promise<CardApiResult<{ json: unknown }>> {
  let answer: Response
  try {
    answer = await fetcher(url, init)
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (answer.ok) return { isOk: true, json }
  const error = apiErrorSchema.safeParse(json)
  return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
}
