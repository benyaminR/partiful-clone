// Gives each run its own email, so the sign-up flow works against a stack that already ran it.
output.email = `maestro-${Date.now()}@partiful-clone.test`
output.title = `Maestro Party ${Date.now()}`

// An Event must start in the future: one week from today, at 19:00 in the editor's timezone.
const start = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
const pad = (n) => String(n).padStart(2, '0')
output.startDate = `${start.getFullYear()}-${pad(start.getMonth() + 1)}-${pad(start.getDate())}`
output.startTime = '19:00'
