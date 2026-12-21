/** How far `timezone`'s wall clock is ahead of UTC at the instant `utcMs`, in milliseconds. */
function zoneOffsetMs(utcMs: number, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone, hourCycle: 'h23',
    year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
  }).formatToParts(new Date(utcMs))
  const part = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value)
  const wallClockAsUtc = Date.UTC(part('year'), part('month') - 1, part('day'), part('hour'), part('minute'), part('second'))
  return wallClockAsUtc - Math.floor(utcMs / 1000) * 1000
}

/** The UTC instant at which `timezone`'s wall clock shows the given date and time. */
export function zonedTimeToUtc(
  { year, month, day, hour, minute }: { year: number, month: number, day: number, hour: number, minute: number },
  timezone: string,
): Date {
  const wallClockAsUtc = Date.UTC(year, month - 1, day, hour, minute)
  const firstGuess = wallClockAsUtc - zoneOffsetMs(wallClockAsUtc, timezone)
  return new Date(wallClockAsUtc - zoneOffsetMs(firstGuess, timezone))
}
