import { apiErrorSchema, gifPickerSchema, gifSearchResponseSchema, type Gif } from '@partiful-clone/shared'

const UNREACHABLE = 'Can\'t reach the server. Try again.'
const UNEXPECTED = 'Something went wrong. Try again.'

/** Whether the GIF picker is shown: the API hides it when it has no Giphy key, and so does an API that can't say. */
export async function fetchGifPicker(apiUrl: string, fetcher: typeof fetch): Promise<boolean> {
  try {
    const answer = await fetcher(`${apiUrl}/gifs/picker`, { method: 'GET' })
    const parsed = gifPickerSchema.safeParse(await answer.json())
    return answer.ok && parsed.success && parsed.data.isAvailable
  } catch {
    return false
  }
}

/** The GIFs matching `query`, or the trending ones when it is empty. */
export async function searchGifs(apiUrl: string, query: string, fetcher: typeof fetch): Promise<{ isOk: true, gifs: Gif[] } | { isOk: false, message: string }> {
  let answer: Response
  try {
    answer = await fetcher(`${apiUrl}/gifs?${new URLSearchParams({ query }).toString()}`, { method: 'GET' })
  } catch {
    return { isOk: false, message: UNREACHABLE }
  }
  const json: unknown = await answer.json().catch(() => undefined)
  if (!answer.ok) {
    const error = apiErrorSchema.safeParse(json)
    return { isOk: false, message: error.success ? error.data.message : UNEXPECTED }
  }
  const parsed = gifSearchResponseSchema.safeParse(json)
  return parsed.success ? { isOk: true, gifs: parsed.data.gifs } : { isOk: false, message: UNEXPECTED }
}
