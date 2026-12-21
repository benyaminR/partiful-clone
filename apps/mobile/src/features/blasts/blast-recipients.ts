import { BLAST_RECIPIENT_CHOICES, type BlastRecipientChoice } from '@partiful-clone/shared'

/**
 * The Blast composer's Blast Recipients once `picked` is tapped: a Guest Status goes in or out, in the picker's order. All
 * already reaches every Guest Status, so it stands alone: picking it clears the others, and picking another drops it.
 */
export function toggleBlastRecipients(recipients: readonly BlastRecipientChoice[], picked: BlastRecipientChoice): BlastRecipientChoice[] {
  if (picked === 'All') return ['All']
  const next = recipients.includes(picked)
    ? recipients.filter((each) => each !== picked)
    : [...recipients.filter((each) => each !== 'All'), picked]
  return BLAST_RECIPIENT_CHOICES.filter((each) => next.includes(each))
}

/** Who a Blast goes to, in words: "All Guests", or its Guest Statuses joined with "and". */
export function blastRecipientsLabel(recipients: readonly BlastRecipientChoice[]): string {
  if (recipients.includes('All')) return 'All Guests'
  if (recipients.length <= 1) return recipients.join('')
  return `${recipients.slice(0, -1).join(', ')} and ${recipients.at(-1)}`
}
