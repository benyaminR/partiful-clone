import type { FastifyInstance, FastifyRequest } from 'fastify'
import { eq } from 'drizzle-orm'
import { calendarFilePath, eventLink, formatEventTime } from '@partiful-clone/shared'
import { renderCalendarFile } from './calendar-file.ts'
import type { Database } from './database.ts'
import { isDateTbd } from './date-poll.ts'
import { events } from './schema.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type PreviewedEvent = typeof events.$inferSelect

/**
 * The Event Preview Page (ADR-0005): `GET /e/{id}` answers a minimal HTML card with OG tags, so a
 * shared link unfurls into title, date and cover, and then redirects into the app at the Event Link.
 * Anyone holding the link may open it, signed in or not; a Draft is never revealed. So may the Event's Calendar File,
 * which calendar apps fetch without signing in.
 */
export function registerEventPreviewRoutes(app: FastifyInstance, db: Database): void {
  app.get<{ Params: { id: string } }>('/e/:id', async (request, reply) => {
    const event = await findPreviewedEvent(db, request.params.id)
    reply.type('text/html; charset=utf-8')
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND_PAGE)
    return renderPreviewPage(event, await isDateTbd(db, event.id), originOf(request))
  })

  app.get<{ Params: { id: string } }>('/e/:id/cover.svg', async (request, reply) => {
    const event = await findPreviewedEvent(db, request.params.id)
    if (event === undefined) return reply.code(404).type('text/plain; charset=utf-8').send('This Event does not exist')
    return reply.type('image/svg+xml; charset=utf-8').send(renderCover(event))
  })

  app.get<{ Params: { id: string } }>(calendarFilePath(':id'), async (request, reply) => {
    const event = await findPreviewedEvent(db, request.params.id)
    if (event === undefined) return reply.code(404).type('text/plain; charset=utf-8').send('This Event does not exist')
    // Until the Host picks the Date Poll's winner the Event's date is only a placeholder, so there is nothing to add yet.
    if (await isDateTbd(db, event.id)) return reply.code(404).type('text/plain; charset=utf-8').send('This Event\'s date is TBD')
    return reply.type('text/calendar; charset=utf-8')
      .header('content-disposition', 'inline; filename="event.ics"')
      .send(renderCalendarFile(event, new Date()))
  })
}

/** The Event with `id` unless it is missing or a Draft. */
async function findPreviewedEvent(db: Database, id: string): Promise<PreviewedEvent | undefined> {
  if (!UUID.test(id)) return undefined
  const [event] = await db.select().from(events).where(eq(events.id, id))
  return event === undefined || event.status === 'Draft' ? undefined : event
}

/** The origin the request reached the API at, so the page's absolute URLs point back to it. */
const originOf = (request: FastifyRequest): string => `${request.protocol}://${request.host}`

/** The Event Preview Page; "Date TBD" in place of the date while the Event's Date Poll has no winner. */
function renderPreviewPage(event: PreviewedEvent, isDateTbd: boolean, origin: string): string {
  const title = escapeHtml(event.title)
  const when = isDateTbd ? 'Date TBD' : formatEventTime(event)
  const time = escapeHtml(when)
  // Anyone holding the link may open the page, so an address hidden until Going shows only its city.
  const location = event.isAddressHiddenUntilGoing ? event.locationCity : event.locationText
  const description = escapeHtml([when, location].filter((part) => part !== null).join(' · '))
  const pageUrl = escapeHtml(`${origin}/e/${event.id}`)
  const coverUrl = escapeHtml(`${origin}/e/${event.id}/cover.svg`)
  const link = escapeHtml(eventLink(event.id))
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta property="og:type" content="website">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:image" content="${coverUrl}">
<meta property="og:url" content="${pageUrl}">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=${link}">
<style>
body { margin: 0; font-family: -apple-system, system-ui, sans-serif; background: #111; color: #fff; display: flex; justify-content: center; }
main { max-width: 480px; width: 100%; padding: 24px; box-sizing: border-box; }
.cover { width: 100%; border-radius: 16px; display: block; }
h1 { margin: 20px 0 8px; font-size: 28px; }
p { margin: 4px 0; color: #ccc; }
.open { display: block; margin-top: 24px; padding: 14px; border-radius: 12px; background: #fff; color: #111; text-align: center; text-decoration: none; font-weight: 600; }
</style>
</head>
<body>
<main>
<img class="cover" src="${coverUrl}" alt="">
<h1>${title}</h1>
<p>${time}</p>
${location === null ? '' : `<p>${escapeHtml(location)}</p>\n`}<a class="open" href="${link}">Open in the app</a>
</main>
</body>
</html>
`
}

/** The Event's cover: until Events have their own covers, a generated card bearing the title. */
function renderCover(event: PreviewedEvent): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff5f8f"/><stop offset="1" stop-color="#6a3cff"/></linearGradient></defs>
<rect width="1200" height="630" fill="url(#g)"/>
<text x="600" y="315" fill="#fff" font-family="-apple-system, system-ui, sans-serif" font-size="72" font-weight="700" text-anchor="middle" dominant-baseline="middle">${escapeHtml(event.title)}</text>
</svg>
`
}

const EVENT_NOT_FOUND_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Event not found</title></head>
<body><p>This Event does not exist.</p></body></html>
`

const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }

const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]!)
