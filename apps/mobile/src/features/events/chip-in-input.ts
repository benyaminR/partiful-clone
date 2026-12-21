import {
  CHIP_IN_HANDLE_APPS, chipInRequestSchema, type ChipIn, type ChipInCurrency, type ChipInHandleApp, type ChipInRequest, type ChipInRequirement,
} from '@partiful-clone/shared'
import type { InputReading } from '@/features/auth/auth-input'

/** What the Chip In screen's fields hold: one handle field per app, blank for an app the Host doesn't use. */
export interface ChipInInput {
  /** The Chip In toggle. Off means the Event has no Chip In. */
  hasChipIn: boolean
  requirement: ChipInRequirement
  amount: string
  currency: ChipInCurrency
  handles: Record<ChipInHandleApp, string>
}

/** The fields checked against the API's contract: the request to send, or the first problem to show. */
export function readChipInInput(input: ChipInInput): InputReading<ChipInRequest> {
  if (!input.hasChipIn) return { isValid: true, request: { chipIn: null } }

  const handles = CHIP_IN_HANDLE_APPS
    .map((app) => ({ app, handle: input.handles[app].trim() }))
    .filter(({ handle }) => handle !== '')
  const parsed = chipInRequestSchema.safeParse({
    chipIn: { requirement: input.requirement, amount: input.amount.trim(), currency: input.currency, handles },
  })
  if (!parsed.success) return { isValid: false, message: parsed.error.issues[0]?.message ?? 'Check your Chip In' }
  return { isValid: true, request: parsed.data }
}

/** The fields filled with the Event's Chip In, so a Host can change it; a new one starts Optional, in USD. */
export function toChipInInput(chipIn: ChipIn | null): ChipInInput {
  const handles = Object.fromEntries(CHIP_IN_HANDLE_APPS.map((app) => [app, chipIn?.handles.find((handle) => handle.app === app)?.handle ?? '']))
  return {
    hasChipIn: chipIn !== null,
    requirement: chipIn?.requirement ?? 'Optional',
    amount: chipIn?.amount ?? '',
    currency: chipIn?.currency ?? 'USD',
    handles: handles as Record<ChipInHandleApp, string>,
  }
}
