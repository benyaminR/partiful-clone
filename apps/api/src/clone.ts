import { randomUUID } from 'node:crypto'
import { asc, eq } from 'drizzle-orm'
import type { Database } from './database.ts'
import { coverStorageKey } from './images.ts'
import type { ObjectStorage } from './object-storage.ts'
import { autoReminders, chipIns, eventCustomFields, events, eventSections, questionnaireQuestions, ticketTiers } from './schema.ts'

/**
 * Clones the Event into a new Draft hosted by `hostId` and returns the Clone's id. The Clone copies the Event's
 * settings and content only: none of its Guests, Cohosts, Cohost Link, Tickets, comments or photos, nor its link to a Community, and its
 * Auto-Reminders are unsent. An uploaded Cover is copied, so each Event keeps its own image.
 */
export async function cloneEvent(db: Database, objectStorage: ObjectStorage, eventId: string, hostId: string): Promise<string> {
  const [original] = await db.select().from(events).where(eq(events.id, eventId))
  const { id: _id, status: _status, hostId: _hostId, areRsvpsClosed: _areRsvpsClosed, clonedFromId: _clonedFromId, communityId: _communityId, createdAt: _createdAt, ...settings } = original!
  const coverUploadKey = settings.coverUploadKey === null ? null : await copyCover(objectStorage, settings.coverUploadKey)

  return db.transaction(async (tx) => {
    const [clone] = await tx.insert(events).values({ ...settings, coverUploadKey, hostId, clonedFromId: eventId }).returning({ id: events.id })
    const cloneId = clone!.id

    const customFields = await tx.select().from(eventCustomFields).where(eq(eventCustomFields.eventId, eventId)).orderBy(asc(eventCustomFields.position))
    if (customFields.length > 0) await tx.insert(eventCustomFields).values(customFields.map((field) => ({ ...field, eventId: cloneId })))

    const sections = await tx.select().from(eventSections).where(eq(eventSections.eventId, eventId)).orderBy(asc(eventSections.position))
    if (sections.length > 0) await tx.insert(eventSections).values(sections.map((section) => ({ ...section, eventId: cloneId })))

    const [chipIn] = await tx.select().from(chipIns).where(eq(chipIns.eventId, eventId))
    if (chipIn !== undefined) await tx.insert(chipIns).values({ ...chipIn, eventId: cloneId })

    const questions = await tx.select().from(questionnaireQuestions).where(eq(questionnaireQuestions.eventId, eventId))
    if (questions.length > 0) await tx.insert(questionnaireQuestions).values(questions.map(({ id: _questionId, ...question }) => ({ ...question, eventId: cloneId })))

    const tiers = await tx.select().from(ticketTiers).where(eq(ticketTiers.eventId, eventId))
    if (tiers.length > 0) await tx.insert(ticketTiers).values(tiers.map(({ id: _tierId, ...tier }) => ({ ...tier, eventId: cloneId })))

    const [reminders] = await tx.select().from(autoReminders).where(eq(autoReminders.eventId, eventId))
    if (reminders !== undefined) {
      await tx.insert(autoReminders).values({ ...reminders, eventId: cloneId, rsvpReminderSentAt: null, startReminderSentAt: null })
    }
    return cloneId
  })
}

/** Copies an uploaded Cover's image to a new key and returns that key, or `null` if the image is gone. */
async function copyCover(objectStorage: ObjectStorage, coverUploadKey: string): Promise<string | null> {
  const image = await objectStorage.readObject(coverStorageKey(coverUploadKey))
  if (image === undefined) return null
  const copiedKey = randomUUID()
  await objectStorage.putObject(coverStorageKey(copiedKey), image.body, image.contentType)
  return copiedKey
}
