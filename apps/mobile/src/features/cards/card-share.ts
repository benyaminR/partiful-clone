import type { Card } from '@partiful-clone/shared'

/** What the native share sheet sends for a Card: its title, then its Card Link. */
export function cardShare({ title, link }: Pick<Card, 'title' | 'link'>): { title: string, message: string } {
  return { title, message: `${title} ${link}` }
}
