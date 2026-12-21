import type { FastifyInstance, FastifyRequest } from 'fastify'
import { eq } from 'drizzle-orm'
import { eventLink } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { events } from './schema.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type PreviewedEvent = Pick<typeof events.$inferSelect, 'id' | 'title' | 'startsAt' | 'endsAt' | 'timezone' | 'locationText'>

/**
 * The Event Preview Page (ADR-0005): `GET /e/{id}` answers a minimal HTML card with OG tags, so a
 * shared link unfurls into title, date and cover, and then redirects into the app at the Event Link.
 * Anyone holding the link may open it, signed in or not; a Draft is never revealed.
 */
export function registerEventPreviewRoutes(app: FastifyInstance, db: Database): void {
  app.get<{ Params: { id: string } }>('/e/:id', async (request, reply) => {
    const event = await findPreviewedEvent(db, request.params.id)
    reply.type('text/html; charset=utf-8')
    if (event === undefined) return reply.code(404).send(EVENT_NOT_FOUND_PAGE)
    return renderPreviewPage(event, originOf(request))
  })

  app.get<{ Params: { id: string } }>('/e/:id/cover.svg', async (request, reply) => {
    const event = await findPreviewedEvent(db, request.params.id)
    if (event === undefined) return reply.code(404).type('text/plain; charset=utf-8').send('This Event does not exist')
    return reply.type('image/svg+xml; charset=utf-8').send(renderCover(event))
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

function renderPreviewPage(event: PreviewedEvent, origin: string): string {
  const title = escapeHtml(event.title)
  const time = escapeHtml(formatEventTime(event))
  const description = escapeHtml([formatEventTime(event), event.locationText].filter((part) => part !== null).join(' · '))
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
${event.locationText === null ? '' : `<p>${escapeHtml(event.locationText)}</p>\n`}<a class="open" href="${link}">Open in the app</a>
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

/**
 * The Event's date and time in its timezone with the zone named, e.g.
 * `Fri, Jan 15, 2027 · 7:00 PM – 11:30 PM EST`, the way the app's Event page shows them.
 */
function formatEventTime({ startsAt, endsAt, timezone }: Pick<PreviewedEvent, 'startsAt' | 'endsAt' | 'timezone'>): string {
  const startText = `${formatDate(startsAt, timezone)} · ${formatTime(startsAt, timezone)}`
  const zone = zoneName(startsAt, timezone)
  if (endsAt === null) return `${startText} ${zone}`

  const endDate = formatDate(endsAt, timezone)
  const endText = endDate === formatDate(startsAt, timezone) ? formatTime(endsAt, timezone) : `${endDate} · ${formatTime(endsAt, timezone)}`
  return `${startText} – ${endText} ${zone}`
}

const formatDate = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }).format(date)

// Newer ICU puts a narrow no-break space before AM/PM; a plain space reads the same everywhere.
const formatTime = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', minute: '2-digit' }).format(date).replace(/\s/g, ' ')

const zoneName = (date: Date, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'short' }).formatToParts(date)
    .find((part) => part.type === 'timeZoneName')?.value ?? timeZone
