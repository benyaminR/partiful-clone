import type { CustomFieldIcon, QuickChip } from '@partiful-clone/shared'

/** What a Custom Field's row in the Event editor holds. A blank URL means the Custom Field has none. */
export interface CustomFieldInput {
  label: string
  icon: CustomFieldIcon
  url: string
}

/** What an Event Section's row in the Event editor holds. */
export interface EventSectionInput {
  title: string
  body: string
}

/** The Custom Fields with the Quick Chip's preset Custom Field added last. */
export const addQuickChip = (customFields: CustomFieldInput[], quickChip: QuickChip): CustomFieldInput[] =>
  [...customFields, { label: quickChip.label, icon: quickChip.icon, url: '' }]

/** The list with the item at `index` moved `offset` places (-1 up, 1 down); unchanged if it would leave the list. */
export function moveItem<Item>(items: Item[], index: number, offset: -1 | 1): Item[] {
  const target = index + offset
  if (target < 0 || target >= items.length) return items
  const moved = [...items]
  ;[moved[index], moved[target]] = [moved[target]!, moved[index]!]
  return moved
}
