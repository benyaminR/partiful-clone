import { asc, eq } from 'drizzle-orm'
import type { CustomField, CustomFieldIcon, EventSection } from '@partiful-clone/shared'
import type { Database } from './database.ts'
import { eventCustomFields, eventSections } from './schema.ts'

/** An Event's Custom Fields and Event Sections, each list in the order the Event page shows it. */
export interface CustomFieldsAndSections {
  customFields: { label: string, icon: CustomFieldIcon, url?: string | undefined }[]
  sections: EventSection[]
}

/** A transaction of the database, so an Event and its lists are written together or not at all. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0]

/** Replaces the Event's Custom Fields and Event Sections with the given ones, keeping their order. Run it in the transaction that writes the Event. */
export async function replaceCustomFieldsAndSections(tx: Transaction, eventId: string, { customFields, sections }: CustomFieldsAndSections): Promise<void> {
  await tx.delete(eventCustomFields).where(eq(eventCustomFields.eventId, eventId))
  await tx.delete(eventSections).where(eq(eventSections.eventId, eventId))
  if (customFields.length > 0) {
    await tx.insert(eventCustomFields).values(customFields.map(({ label, icon, url }, position) => ({ eventId, position, label, icon, url: url ?? null })))
  }
  if (sections.length > 0) {
    await tx.insert(eventSections).values(sections.map(({ title, body }, position) => ({ eventId, position, title, body })))
  }
}

/** The Event's Custom Fields and Event Sections, in their order. */
export async function readCustomFieldsAndSections(db: Database, eventId: string): Promise<{ customFields: CustomField[], sections: EventSection[] }> {
  const customFields = await db.select({ label: eventCustomFields.label, icon: eventCustomFields.icon, url: eventCustomFields.url })
    .from(eventCustomFields).where(eq(eventCustomFields.eventId, eventId)).orderBy(asc(eventCustomFields.position))
  const sections = await db.select({ title: eventSections.title, body: eventSections.body })
    .from(eventSections).where(eq(eventSections.eventId, eventId)).orderBy(asc(eventSections.position))
  return { customFields, sections }
}
