import { randomUUID } from 'node:crypto'
import { afterAll, describe, expect, inject, it } from 'vitest'
import { eventPageSchema, eventSchema, questionnaireResponsesSchema, sessionSchema } from '@partiful-clone/shared'
import { buildApp } from './app.ts'
import { createDatabase } from './database.ts'

const { sql } = createDatabase(inject('databaseUrl'))
const app = buildApp({ sql })

afterAll(async () => {
  await app.close()
  await sql.end()
})

type AuthorizationHeaders = Record<string, string>

async function signUpUser() {
  const email = `user-${randomUUID()}@example.com`
  const answer = await app.inject({ method: 'POST', url: '/auth/sign-up', payload: { email, password: 'correct-horse', acceptedTerms: true } })
  const session = sessionSchema.parse(answer.json())
  return { user: session.user, email, headers: { authorization: `Bearer ${session.accessToken}` } }
}

const rooftop = { title: 'Rooftop drinks', startsAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), timezone: 'America/New_York' }

async function createPublishedEvent(headers: AuthorizationHeaders) {
  const event = eventSchema.parse((await app.inject({ method: 'POST', url: '/events', headers, payload: rooftop })).json())
  await app.inject({ method: 'POST', url: `/events/${event.id}/publish`, headers })
  return event
}

const saveQuestionnaire = (headers: AuthorizationHeaders, eventId: string, payload: object) =>
  app.inject({ method: 'PUT', url: `/events/${eventId}/questionnaire`, headers, payload })

const viewEventPage = async (headers: AuthorizationHeaders, eventId: string) =>
  eventPageSchema.parse((await app.inject({ method: 'GET', url: `/events/${eventId}`, headers })).json())

const allergies = { kind: 'Short Answer', prompt: 'Any allergies?', isRequired: true }
const mainCourse = { kind: 'Multiple Choice', prompt: 'Main course', isRequired: false, choices: ['Fish', 'Pasta'] }

describe('PUT /events/:id/questionnaire', () => {
  it('starts an Event with no Questionnaire', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await viewEventPage(host.headers, event.id)).questionnaire).toEqual({ isEnabled: false, questions: [] })
  })

  it('saves the Host\'s Questionnaire in their order and shows it on the Event page', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await saveQuestionnaire(host.headers, event.id, { isEnabled: true, questions: [allergies, mainCourse] })

    expect(answer.statusCode).toBe(200)
    const expected = {
      isEnabled: true,
      questions: [
        { id: expect.any(String), kind: 'Short Answer', prompt: 'Any allergies?', isRequired: true, choices: [] },
        { id: expect.any(String), kind: 'Multiple Choice', prompt: 'Main course', isRequired: false, choices: ['Fish', 'Pasta'] },
      ],
    }
    expect(eventPageSchema.parse(answer.json()).questionnaire).toEqual(expected)
    expect((await viewEventPage(guest.headers, event.id)).questionnaire).toEqual(expected)
  })

  it('reorders the questions, keeping each one\'s id', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const saved = eventPageSchema.parse((await saveQuestionnaire(host.headers, event.id, { isEnabled: true, questions: [allergies, mainCourse] })).json())
    const [first, second] = saved.questionnaire.questions

    const answer = await saveQuestionnaire(host.headers, event.id, { isEnabled: true, questions: [second, { ...first, isRequired: false }] })

    expect(eventPageSchema.parse(answer.json()).questionnaire.questions).toEqual([second, { ...first, isRequired: false }])
  })

  it('removes the questions the Host left out', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)
    const saved = eventPageSchema.parse((await saveQuestionnaire(host.headers, event.id, { isEnabled: true, questions: [allergies, mainCourse] })).json())

    const answer = await saveQuestionnaire(host.headers, event.id, { isEnabled: false, questions: [saved.questionnaire.questions[1]] })

    expect(eventPageSchema.parse(answer.json()).questionnaire).toEqual({ isEnabled: false, questions: [saved.questionnaire.questions[1]] })
  })

  it('drops the Guests\' answers a question can no longer take when the Host changes its choices', async () => {
    const host = await signUpUser()
    const fishGuest = await signUpUser()
    const daysGuest = await signUpUser()
    const { event, questionIds: [mainCourseId, daysId] } = await createEventWithQuestionnaire(host.headers, [mainCourse, days])
    await rsvp(fishGuest.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: mainCourseId, answer: 'Fish' }] })
    await rsvp(daysGuest.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: daysId, answer: ['Fri', 'Sun'] }] })

    await saveQuestionnaire(host.headers, event.id, {
      isEnabled: true,
      questions: [{ ...mainCourse, id: mainCourseId, choices: ['Pasta', 'Salad'] }, { ...days, id: daysId, choices: ['Sat', 'Sun'] }],
    })

    expect((await viewEventPage(fishGuest.headers, event.id)).viewerAnswers).toEqual([])
    expect((await viewEventPage(daysGuest.headers, event.id)).viewerAnswers).toEqual([{ questionId: daysId, answer: ['Sun'] }])
  })

  it('rejects a Questionnaire from a User who is not a Host', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await saveQuestionnaire(guest.headers, event.id, { isEnabled: true, questions: [allergies] })

    expect(answer.statusCode).toBe(403)
    expect(answer.json()).toEqual({ error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })
    expect((await viewEventPage(host.headers, event.id)).questionnaire).toEqual({ isEnabled: false, questions: [] })
  })

  it('rejects a Multiple Choice question with fewer than 2 choices', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    const answer = await saveQuestionnaire(host.headers, event.id, { isEnabled: true, questions: [{ ...mainCourse, choices: ['Fish'] }] })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_request', message: 'Give a Multiple Choice or Checkbox question at least 2 choices' })
  })

  it('rejects a signed-out request and answers 404 for an id that is not an Event', async () => {
    const host = await signUpUser()
    const event = await createPublishedEvent(host.headers)

    expect((await saveQuestionnaire({}, event.id, { isEnabled: true, questions: [] })).statusCode).toBe(401)
    expect((await saveQuestionnaire(host.headers, randomUUID(), { isEnabled: true, questions: [] })).statusCode).toBe(404)
  })
})

const rsvp = (headers: AuthorizationHeaders, eventId: string, payload: object) =>
  app.inject({ method: 'POST', url: `/events/${eventId}/rsvp`, headers, payload })

/** A Published Event whose Questionnaire asks the given questions, and their ids in order. */
async function createEventWithQuestionnaire(headers: AuthorizationHeaders, questions: object[], isEnabled = true) {
  const event = await createPublishedEvent(headers)
  const saved = eventPageSchema.parse((await saveQuestionnaire(headers, event.id, { isEnabled, questions })).json())
  return { event, questionIds: saved.questionnaire.questions.map(({ id }) => id) }
}

const days = { kind: 'Checkbox', prompt: 'Which days can you make?', isRequired: false, choices: ['Fri', 'Sat', 'Sun'] }

const QUESTIONNAIRE_INCOMPLETE = { error: 'questionnaire_incomplete', message: 'Answer every required question' }

describe('POST /events/:id/rsvp with a Questionnaire', () => {
  it('turns away an RSVP of Going that leaves a required question unanswered', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event, questionIds: [mainCourseId] } = await createEventWithQuestionnaire(host.headers, [mainCourse, allergies])

    const answer = await rsvp(guest.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: mainCourseId, answer: 'Fish' }] })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual(QUESTIONNAIRE_INCOMPLETE)
    expect((await viewEventPage(guest.headers, event.id)).viewerGuestStatus).toBeNull()
  })

  it('turns away an RSVP of Maybe whose required answer is blank', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event, questionIds: [allergiesId] } = await createEventWithQuestionnaire(host.headers, [allergies])

    const answer = await rsvp(guest.headers, event.id, { guestStatus: 'Maybe', answers: [{ questionId: allergiesId, answer: '   ' }] })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual(QUESTIONNAIRE_INCOMPLETE)
  })

  it('records an RSVP with every required question answered, and shows the Guest their answers', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event, questionIds: [allergiesId, mainCourseId, daysId] } = await createEventWithQuestionnaire(host.headers, [allergies, mainCourse, days])
    const answers = [{ questionId: allergiesId, answer: 'Peanuts' }, { questionId: daysId, answer: ['Fri', 'Sun'] }]

    const answer = await rsvp(guest.headers, event.id, { guestStatus: 'Going', answers })

    expect(answer.statusCode).toBe(200)
    const page = eventPageSchema.parse(answer.json())
    expect(page.viewerGuestStatus).toBe('Going')
    expect(page.viewerAnswers).toEqual(answers)
    expect(mainCourseId).toBeDefined()
  })

  it('replaces the Guest\'s answers when they RSVP again', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event, questionIds: [allergiesId, mainCourseId] } = await createEventWithQuestionnaire(host.headers, [allergies, mainCourse])
    await rsvp(guest.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: allergiesId, answer: 'Peanuts' }, { questionId: mainCourseId, answer: 'Fish' }] })

    const answer = await rsvp(guest.headers, event.id, { guestStatus: 'Maybe', answers: [{ questionId: allergiesId, answer: 'None' }] })

    expect(eventPageSchema.parse(answer.json()).viewerAnswers).toEqual([{ questionId: allergiesId, answer: 'None' }])
  })

  it('asks nothing of a Guest who RSVPs Can\'t Go', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event } = await createEventWithQuestionnaire(host.headers, [allergies])

    const answer = await rsvp(guest.headers, event.id, { guestStatus: 'Can\'t Go' })

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json()).viewerGuestStatus).toBe('Can\'t Go')
  })

  it('asks nothing while the Questionnaire is off', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event } = await createEventWithQuestionnaire(host.headers, [allergies], false)

    const answer = await rsvp(guest.headers, event.id, { guestStatus: 'Going' })

    expect(answer.statusCode).toBe(200)
    expect(eventPageSchema.parse(answer.json()).viewerGuestStatus).toBe('Going')
  })

  it('rejects a Multiple Choice answer that is not one of the question\'s choices', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event, questionIds: [mainCourseId] } = await createEventWithQuestionnaire(host.headers, [mainCourse])

    const answer = await rsvp(guest.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: mainCourseId, answer: 'Steak' }] })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_answer', message: 'Pick from the question\'s choices' })
  })

  it('rejects a Checkbox answer with a choice the question does not offer', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event, questionIds: [daysId] } = await createEventWithQuestionnaire(host.headers, [days])

    const answer = await rsvp(guest.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: daysId, answer: ['Fri', 'Mon'] }] })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_answer', message: 'Pick from the question\'s choices' })
  })

  it('rejects an answer to a question the Event\'s Questionnaire does not ask', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event } = await createEventWithQuestionnaire(host.headers, [allergies])

    const answer = await rsvp(guest.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: randomUUID(), answer: 'Peanuts' }] })

    expect(answer.statusCode).toBe(400)
    expect(answer.json()).toEqual({ error: 'invalid_answer', message: 'Answer only this Event\'s questions' })
  })
})

const viewResponses = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/questionnaire-responses`, headers })

const exportResponses = (headers: AuthorizationHeaders, eventId: string) =>
  app.inject({ method: 'GET', url: `/events/${eventId}/questionnaire-responses.csv`, headers })

/** How the API shows a User signed up as `email`: the part before the @. */
const displayNameOf = (email: string) => email.split('@')[0]

describe('GET /events/:id/questionnaire-responses', () => {
  it('shows the Host each Guest\'s answers, earliest RSVP first', async () => {
    const host = await signUpUser()
    const ada = await signUpUser()
    const grace = await signUpUser()
    const { event, questionIds: [allergiesId, daysId] } = await createEventWithQuestionnaire(host.headers, [allergies, days])
    await rsvp(ada.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: allergiesId, answer: 'Peanuts' }, { questionId: daysId, answer: ['Sat'] }] })
    await rsvp(grace.headers, event.id, { guestStatus: 'Maybe', answers: [{ questionId: allergiesId, answer: 'None' }] })

    const answer = await viewResponses(host.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(questionnaireResponsesSchema.parse(answer.json())).toEqual({
      questions: (await viewEventPage(host.headers, event.id)).questionnaire.questions,
      responses: [
        {
          guest: { id: ada.user.id, displayName: displayNameOf(ada.email) },
          guestStatus: 'Going',
          answers: [{ questionId: allergiesId, answer: 'Peanuts' }, { questionId: daysId, answer: ['Sat'] }],
        },
        { guest: { id: grace.user.id, displayName: displayNameOf(grace.email) }, guestStatus: 'Maybe', answers: [{ questionId: allergiesId, answer: 'None' }] },
      ],
    })
  })

  it('leaves out Guests who answered nothing', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event } = await createEventWithQuestionnaire(host.headers, [allergies])
    await rsvp(guest.headers, event.id, { guestStatus: 'Can\'t Go' })

    expect(questionnaireResponsesSchema.parse((await viewResponses(host.headers, event.id)).json()).responses).toEqual([])
  })

  it('shows the responses to Hosts only', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event, questionIds: [allergiesId] } = await createEventWithQuestionnaire(host.headers, [allergies])
    await rsvp(guest.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: allergiesId, answer: 'Peanuts' }] })

    for (const view of [viewResponses, exportResponses]) {
      const answer = await view(guest.headers, event.id)
      expect(answer.statusCode).toBe(403)
      expect(answer.json()).toEqual({ error: 'not_a_host', message: 'Only the Event\'s Hosts can do this' })
    }
  })
})

describe('GET /events/:id/questionnaire-responses.csv', () => {
  it('exports a row per Guest with a column per question, in the Host\'s order', async () => {
    const host = await signUpUser()
    const ada = await signUpUser()
    const grace = await signUpUser()
    const { event, questionIds: [allergiesId, mainCourseId, daysId] } = await createEventWithQuestionnaire(host.headers, [allergies, mainCourse, days])
    await rsvp(ada.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: allergiesId, answer: 'Peanuts, "lots"' }, { questionId: daysId, answer: ['Fri', 'Sun'] }] })
    await rsvp(grace.headers, event.id, { guestStatus: 'Maybe', answers: [{ questionId: allergiesId, answer: 'None' }, { questionId: mainCourseId, answer: 'Fish' }] })

    const answer = await exportResponses(host.headers, event.id)

    expect(answer.statusCode).toBe(200)
    expect(answer.headers['content-type']).toBe('text/csv; charset=utf-8')
    expect(answer.body).toBe([
      'Guest,Guest Status,Any allergies?,Main course,Which days can you make?',
      `${displayNameOf(ada.email)},Going,"Peanuts, ""lots""",,Fri; Sun`,
      `${displayNameOf(grace.email)},Maybe,None,Fish,`,
      '',
    ].join('\r\n'))
  })

  it('keeps an answer that starts like a spreadsheet formula from running as one', async () => {
    const host = await signUpUser()
    const guest = await signUpUser()
    const { event, questionIds: [allergiesId] } = await createEventWithQuestionnaire(host.headers, [allergies])
    await rsvp(guest.headers, event.id, { guestStatus: 'Going', answers: [{ questionId: allergiesId, answer: '=HYPERLINK("x")' }] })

    const answer = await exportResponses(host.headers, event.id)

    expect(answer.body.split('\r\n')[1]).toBe(`${displayNameOf(guest.email)},Going,"'=HYPERLINK(""x"")"`)
  })
})
