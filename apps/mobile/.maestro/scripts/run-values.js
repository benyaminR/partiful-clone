// Gives each run its own email and names, so the flows work against a stack that already ran them.
const runId = Date.now()
output.email = `maestro-${runId}@partiful-clone.test`
output.title = `Maestro Event ${runId}`
output.communityName = `Maestro Community ${runId}`

// An Event must start in the future: one week from today, at 19:00 in the editor's timezone.
const start = new Date(runId + 7 * 24 * 60 * 60 * 1000)
const pad = (n) => String(n).padStart(2, '0')
output.startDate = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`
output.startTime = '19:00'
