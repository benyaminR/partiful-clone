// The database schema (Drizzle). Tables are added by the tickets that need them;
// run `pnpm db:generate` after a change to write the migration into ./drizzle.
import {
  COMMUNITY_ROLES, DEFAULT_EFFECT, DEFAULT_RSVP_BUTTON_STYLE, DEFAULT_THEME, DEFAULT_TITLE_FONT, EVENT_STATUSES, GUEST_STATUSES, NOTIFICATION_KINDS,
  type Answer, type Blast, type BlastRecipientChoice, type ChipInCurrency, type ChipInHandle, type ChipInRequirement, type CustomFieldIcon, type DatePollResultPost, type Effect, type EventChange, type EventChangePost, type GuestListDisplay, type PhotoPost, type QuestionKind, type Visibility,
  type RsvpButtonStyle, type TicketCurrency, type Theme, type TitleFont,
} from '@partiful-clone/shared'
import { type AnyPgColumn, boolean, date, doublePrecision, index, integer, jsonb, numeric, pgEnum, pgTable, primaryKey, text, timestamp, unique, uniqueIndex, uuid } from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  firstName: text('first_name'),
  lastName: text('last_name'),
  /** Key of the User's photo in object storage. */
  avatarKey: text('avatar_key'),
  /** The year is private: only the month and day are ever shown to other Users. */
  birthday: date('birthday'),
  /** E.164, used only for contact matching and never shown to other Users. */
  phoneE164: text('phone_e164'),
  /** The secret token naming the User's Calendar Sync Feed; `null` until they first open Calendar Sync. */
  calendarSyncToken: text('calendar_sync_token').unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/** One row per live session. Only a hash of the refresh token is stored. */
export const refreshTokens = pgTable('refresh_tokens', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  tokenHash: text('token_hash').notNull().unique(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const eventStatus = pgEnum('event_status', EVENT_STATUSES)

/** An Event. Times are stored in UTC with the IANA zone they are shown in. */
export const events = pgTable('events', {
  id: uuid('id').primaryKey().defaultRandom(),
  hostId: uuid('host_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: eventStatus('status').notNull().default('Draft'),
  title: text('title').notNull(),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  timezone: text('timezone').notNull(),
  locationText: text('location_text'),
  /** Set only when the Host picked a Location Suggestion; a free-text location has no coordinates. */
  locationLatitude: doublePrecision('location_latitude'),
  locationLongitude: doublePrecision('location_longitude'),
  description: text('description'),
  /** The Poster from the bundled library that is the Event's Cover, if the Host picked one. */
  coverPosterId: text('cover_poster_id'),
  /** Key of the image the Host uploaded as the Event's Cover, in object storage. */
  coverUploadKey: text('cover_upload_key'),
  /** Giphy's id of the GIF picked as the Cover. */
  coverGifId: text('cover_gif_id'),
  titleFont: text('title_font').$type<TitleFont>().notNull().default(DEFAULT_TITLE_FONT),
  theme: text('theme').$type<Theme>().notNull().default(DEFAULT_THEME),
  effect: text('effect').$type<Effect>().notNull().default(DEFAULT_EFFECT),
  /** When off, Guests are offered only Going and Can't Go. */
  isMaybeEnabled: boolean('maybe_enabled').notNull().default(true),
  rsvpButtonStyle: text('rsvp_button_style').$type<RsvpButtonStyle>().notNull().default(DEFAULT_RSVP_BUTTON_STYLE),
  rsvpDeadline: timestamp('rsvp_deadline', { withTimezone: true }),
  /** Allow Guests To Invite Mutuals: Going and Maybe Guests may invite their Mutuals, not only Hosts and Cohosts. */
  allowsGuestsToInviteMutuals: boolean('allows_guests_to_invite_mutuals').notNull().default(false),
  /** Set once the RSVP Deadline has passed: by the scheduler's job, or straight away when a Host sets a deadline already past. */
  areRsvpsClosed: boolean('rsvps_closed').notNull().default(false),
  /** Going spots, Plus Ones included; `null` for Unlimited. */
  capacity: integer('capacity'),
  waitlistEnabled: boolean('waitlist_enabled').notNull().default(false),
  plusOneLimit: integer('plus_one_limit').notNull().default(0),
  /** Require Guest Approval: an RSVP of Going or Maybe makes the Guest Pending until a Host decides. */
  requiresGuestApproval: boolean('requires_guest_approval').notNull().default(false),
  visibility: text('visibility').$type<Visibility>().notNull().default('Private'),
  guestListDisplay: text('guest_list_display').$type<GuestListDisplay>().notNull().default('All Guests'),
  /** When on, only Hosts and Going Guests see `location_text`; everyone else sees `location_city`. */
  isAddressHiddenUntilGoing: boolean('address_hidden_until_going').notNull().default(false),
  /** The city of the Location Suggestion the Host picked; `null` for a free-text location. */
  locationCity: text('location_city'),
  /** What the Event is about (e.g. `nye`, `show`), matched by a Collection's rule; none for most Events. */
  tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
  /** Whether Guests answer the Event's Questionnaire when they RSVP. */
  isQuestionnaireEnabled: boolean('questionnaire_enabled').notNull().default(false),
  /** The Event this one is a Clone of; `null` for an Event made from scratch, or once the original is deleted. */
  clonedFromId: uuid('cloned_from_id').references((): AnyPgColumn => events.id, { onDelete: 'set null' }),
  /** The Community the Event is a Linked Event of: at most one; `null` when it is linked to none. */
  communityId: uuid('community_id').references((): AnyPgColumn => communities.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('events_host_id_idx').on(table.hostId), index('events_community_id_idx').on(table.communityId)])

export const guestStatus = pgEnum('guest_status', GUEST_STATUSES)

/** A User attached to an Event in some Guest Status. One per User and Event. */
export const guests = pgTable('guests', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  status: guestStatus('status').notNull(),
  plusOnes: integer('plus_ones').notNull().default(0),
  /** While the Guest is Pending: the Guest Status their RSVP chose, which a Host's approval applies. */
  rsvpGuestStatus: guestStatus('rsvp_guest_status'),
  /** When the Guest last moved to their Guest Status: the Waitlist is promoted in this order. */
  statusChangedAt: timestamp('status_changed_at', { withTimezone: true }).notNull().defaultNow(),
  /** The Guest's Paid Flag: when they said they paid the Chip In; `null` while they have not. Never verified. */
  paidAt: timestamp('paid_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  unique('guests_event_id_user_id_unique').on(table.eventId, table.userId),
  index('guests_user_id_idx').on(table.userId),
])

export const notificationKind = pgEnum('notification_kind', NOTIFICATION_KINDS)

/**
 * An entry in a User's in-app inbox (ADR-0003). `event_id` has no foreign key: a Notification about
 * an Event outlives the Event, so a Guest keeps the cancellation after the Host deletes it.
 */
export const notifications = pgTable('notifications', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: notificationKind('kind').notNull(),
  eventId: uuid('event_id'),
  /** The Community a Community invite is about; no foreign key, like `event_id`. */
  communityId: uuid('community_id'),
  text: text('text').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  readAt: timestamp('read_at', { withTimezone: true }),
}, (table) => [index('notifications_user_id_created_at_idx').on(table.userId, table.createdAt)])

/** A Custom Field of an Event: text with an icon and an optional URL, shown at `position` among the Event's Custom Fields. */
export const eventCustomFields = pgTable('event_custom_fields', {
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  label: text('label').notNull(),
  icon: text('icon').$type<CustomFieldIcon>().notNull(),
  url: text('url'),
}, (table) => [primaryKey({ columns: [table.eventId, table.position] })])

/** An Event Section: a titled piece of extra text, shown at `position` among the Event's Event Sections. */
export const eventSections = pgTable('event_sections', {
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
}, (table) => [primaryKey({ columns: [table.eventId, table.position] })])

/** A Cohost of an Event: a User the Host or a Cohost granted host powers on it, except deleting it or removing the Host. */
export const eventCohosts = pgTable('event_cohosts', {
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.eventId, table.userId] }), index('event_cohosts_user_id_idx').on(table.userId)])

/** A User's Contact Matches: the Users their device contacts' phone numbers matched, as of their latest Contact Matching. No phone number is kept. */
export const contactMatches = pgTable('contact_matches', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  matchedUserId: uuid('matched_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.userId, table.matchedUserId] })])

/** An Event's Cohost Link, while Add Cohost Via Link is on. Turning it off deletes the row; turning it on again makes a new token. */
export const cohostLinks = pgTable('cohost_links', {
  eventId: uuid('event_id').primaryKey().references(() => events.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/** An Event's Chip In, while it has one. Turning it off deletes the row. */
export const chipIns = pgTable('chip_ins', {
  eventId: uuid('event_id').primaryKey().references(() => events.id, { onDelete: 'cascade' }),
  requirement: text('requirement').$type<ChipInRequirement>().notNull(),
  amount: numeric('amount', { precision: 8, scale: 2 }).notNull(),
  currency: text('currency').$type<ChipInCurrency>().notNull(),
  /** In the order the Host added them, at most one per app. */
  handles: jsonb('handles').$type<ChipInHandle[]>().notNull(),
})
/** A question of an Event's Questionnaire, shown at `position` among its questions. */
export const questionnaireQuestions = pgTable('questionnaire_questions', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  kind: text('kind').$type<QuestionKind>().notNull(),
  prompt: text('prompt').notNull(),
  isRequired: boolean('required').notNull().default(false),
  /** What a Multiple Choice or Checkbox question offers; empty for the other kinds. */
  choices: text('choices').array().notNull().default([]),
}, (table) => [index('questionnaire_questions_event_id_idx').on(table.eventId)])

/** A Guest's answer to a question of the Event's Questionnaire: the text written or choice picked, or the choices ticked. */
export const questionnaireAnswers = pgTable('questionnaire_answers', {
  guestId: uuid('guest_id').notNull().references(() => guests.id, { onDelete: 'cascade' }),
  questionId: uuid('question_id').notNull().references(() => questionnaireQuestions.id, { onDelete: 'cascade' }),
  answer: jsonb('answer').$type<Answer['answer']>().notNull(),
}, (table) => [primaryKey({ columns: [table.guestId, table.questionId] })])
/** A Ticket Tier of an Event: a named price and quantity of Tickets, shown at `position` among the Event's Ticket Tiers. */
export const ticketTiers = pgTable('ticket_tiers', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  position: integer('position').notNull(),
  name: text('name').notNull(),
  /** In cents of `currency`; 0 for a free Ticket Tier. */
  priceCents: integer('price_cents').notNull(),
  currency: text('currency').$type<TicketCurrency>().notNull(),
  /** How many Tickets the Ticket Tier has in all, sold ones included. */
  quantity: integer('quantity').notNull(),
}, (table) => [index('ticket_tiers_event_id_idx').on(table.eventId)])

/** A Ticket a User bought through the mock checkout (ADR-0003): one row per Ticket. A Ticket Tier with Tickets can't be removed. */
export const tickets = pgTable('tickets', {
  id: uuid('id').primaryKey().defaultRandom(),
  ticketTierId: uuid('ticket_tier_id').notNull().references(() => ticketTiers.id),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('tickets_ticket_tier_id_idx').on(table.ticketTierId), index('tickets_event_id_user_id_idx').on(table.eventId, table.userId)])

/**
 * An Event's Auto-Reminders, once a Host or Cohost has saved them: the RSVP Reminder to its Invited and Maybe Guests and
 * the Start Reminder to its Going Guests. The scheduler sends each once and records when; an Event without a row has both off.
 */
export const autoReminders = pgTable('auto_reminders', {
  eventId: uuid('event_id').primaryKey().references(() => events.id, { onDelete: 'cascade' }),
  isRsvpReminderEnabled: boolean('is_rsvp_reminder_enabled').notNull(),
  rsvpReminderDaysBefore: integer('rsvp_reminder_days_before').notNull(),
  rsvpReminderSentAt: timestamp('rsvp_reminder_sent_at', { withTimezone: true }),
  isStartReminderEnabled: boolean('is_start_reminder_enabled').notNull(),
  startReminderHoursBefore: integer('start_reminder_hours_before').notNull(),
  startReminderSentAt: timestamp('start_reminder_sent_at', { withTimezone: true }),
})

/** A photo in an Event's Photo Album, uploaded by a Host, a Cohost or a Going Guest. The image is in object storage under `storageKey`. */
export const photos = pgTable('photos', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  uploaderId: uuid('uploader_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  storageKey: text('storage_key').notNull().unique(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('photos_event_id_idx').on(table.eventId)])

/**
 * A post on an Event's Activity Feed: a Comment, a Photo Post, an Event Change Post, a Blast or a Date Poll Result Post. A
 * Comment has its `text`, maybe a `gif_id` and a `comment_photo_id`, and a reply's `parent_id` is the Comment or Blast it
 * replies to (replies are one level deep); a Photo Post has its `photo_id` and goes with its photo; an Event Change Post
 * has its `event_changes`; a Blast has its `text` and its row in `blasts`; a Date Poll Result Post has the
 * `date_poll_option_id` of the date picked.
 */
export const feedPosts = pgTable('feed_posts', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  kind: text('kind').$type<'Comment' | PhotoPost['kind'] | EventChangePost['kind'] | Blast['kind'] | DatePollResultPost['kind']>().notNull().default('Comment'),
  authorId: uuid('author_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  parentId: uuid('parent_id').references((): AnyPgColumn => feedPosts.id, { onDelete: 'cascade' }),
  /** A Comment's text, empty for a Comment of only a GIF or a Comment Photo; null for every other post. */
  text: text('text'),
  photoId: uuid('photo_id').references(() => photos.id, { onDelete: 'cascade' }),
  eventChanges: jsonb('event_changes').$type<EventChange[]>(),
  /** Giphy's id of the Comment's GIF. */
  gifId: text('gif_id'),
  /** The Comment's Comment Photo. */
  commentPhotoId: uuid('comment_photo_id').references((): AnyPgColumn => commentPhotos.id, { onDelete: 'set null' }),
  datePollOptionId: uuid('date_poll_option_id').references((): AnyPgColumn => datePollOptions.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('feed_posts_event_id_created_at_idx').on(table.eventId, table.createdAt)])

/** A User's Mute of an Event: while the row exists, the Event sends them no Notifications. */
export const eventMutes = pgTable('event_mutes', {
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [primaryKey({ columns: [table.eventId, table.userId] })])

/** A Comment Photo uploaded to an Event by `uploaderId`; its image is in object storage under `comment-photos/{id}`. */
export const commentPhotos = pgTable('comment_photos', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  uploaderId: uuid('uploader_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/** A User a Comment @mentions. */
export const mentions = pgTable('mentions', {
  feedPostId: uuid('feed_post_id').notNull().references(() => feedPosts.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
}, (table) => [primaryKey({ columns: [table.feedPostId, table.userId] })])

/** A Blast: the Blast Recipients its Host or Cohost picked and the image they sent with it. Its text is on its Activity Feed post. */
export const blasts = pgTable('blasts', {
  feedPostId: uuid('feed_post_id').primaryKey().references(() => feedPosts.id, { onDelete: 'cascade' }),
  recipients: text('recipient_choices').array().$type<BlastRecipientChoice[]>().notNull(),
  /** Key of the image sent with the Blast, in object storage; `null` for a Blast without one. */
  imageKey: text('image_key'),
})

/** The Guests a Blast went to, fixed when it was sent: only they (and the Event's Hosts and Cohosts) see it on the Activity Feed. */
export const blastRecipients = pgTable('blast_recipients', {
  feedPostId: uuid('feed_post_id').notNull().references(() => feedPosts.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
}, (table) => [primaryKey({ columns: [table.feedPostId, table.userId] }), index('blast_recipients_user_id_idx').on(table.userId)])

/** A Date Poll Option: a date the Host polls the Guests on instead of setting a fixed one. `picked_at` is set on the one the Host picks. */
export const datePollOptions = pgTable('date_poll_options', {
  id: uuid('id').primaryKey().defaultRandom(),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }),
  pickedAt: timestamp('picked_at', { withTimezone: true }),
}, (table) => [index('date_poll_options_event_id_idx').on(table.eventId)])

/** A Date Poll Vote: a User's mark on a Date Poll Option that works for them. */
export const datePollVotes = pgTable('date_poll_votes', {
  optionId: uuid('option_id').notNull().references(() => datePollOptions.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
}, (table) => [primaryKey({ columns: [table.optionId, table.userId] })])

/** A Card: a User's shareable page with a Cover, title and message, drawn on a Theme under an Effect, with no RSVP. */
export const cards = pgTable('cards', {
  id: uuid('id').primaryKey().defaultRandom(),
  authorId: uuid('author_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  message: text('message').notNull(),
  theme: text('theme').$type<Theme>().notNull().default(DEFAULT_THEME),
  effect: text('effect').$type<Effect>().notNull().default(DEFAULT_EFFECT),
  /** The Card's Cover, set as an Event's is: a Poster from the library, an uploaded image or a GIF. */
  coverPosterId: text('cover_poster_id'),
  coverUploadKey: text('cover_upload_key'),
  coverGifId: text('cover_gif_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('cards_author_id_idx').on(table.authorId)])

/** A Community: a standing group of Users. Private (join by its Community Invite Link or by being added) or Public (anyone can join). */
export const communities = pgTable('communities', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  /** Key of the Community's avatar in object storage, served like a User's avatar. */
  avatarKey: text('avatar_key'),
  welcomeDescription: text('welcome_description'),
  visibility: text('visibility').$type<Visibility>().notNull().default('Private'),
  /** Free text, shown as a badge on the Community's header. */
  location: text('location'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

export const communityRole = pgEnum('community_role', COMMUNITY_ROLES)

/** A Community Member and their role. Exactly one Owner per Community. */
export const communityMembers = pgTable('community_members', {
  communityId: uuid('community_id').notNull().references(() => communities.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  role: communityRole('role').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.communityId, table.userId] }),
  index('community_members_user_id_idx').on(table.userId),
  uniqueIndex('community_members_one_owner_idx').on(table.communityId).where(sql`${table.role} = 'Owner'`),
])

/** The token of a Community's Community Invite Link, made with the Community. */
export const communityInvites = pgTable('community_invites', {
  communityId: uuid('community_id').primaryKey().references(() => communities.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
})

/** A Follow: `follower_id` follows `followee_id`'s upcoming Public Events. One per pair; nobody follows themselves. */
export const follows = pgTable('follows', {
  followerId: uuid('follower_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  followeeId: uuid('followee_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.followerId, table.followeeId] }),
  index('follows_followee_id_idx').on(table.followeeId),
])

/** A User's Interested star on a Public Event. Never a Guest Status: it does not make the User a Guest. */
export const interests = pgTable('interests', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.eventId] }),
  index('interests_event_id_idx').on(table.eventId),
])

/** The last time a User opened an Event's page, for Home's recently viewed list. One row per User and Event. */
export const eventViews = pgTable('event_views', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  viewedAt: timestamp('viewed_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.eventId] }),
  index('event_views_event_id_idx').on(table.eventId),
])

/**
 * A User's Personal Reminder (Remind me) on a Public Event: the scheduler sends them one Notification
 * `PERSONAL_REMINDER_HOURS_BEFORE` hours before it starts, and records when.
 */
export const personalReminders = pgTable('personal_reminders', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  eventId: uuid('event_id').notNull().references(() => events.id, { onDelete: 'cascade' }),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.eventId] }),
  index('personal_reminders_event_id_idx').on(table.eventId),
])

/** A Room of a Community, on one topic. Only the Owner and Admins post in one where `only_admins_post` is set, as in Announcements. */
export const rooms = pgTable('rooms', {
  id: uuid('id').primaryKey().defaultRandom(),
  communityId: uuid('community_id').notNull().references(() => communities.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  onlyAdminsPost: boolean('only_admins_post').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [unique('rooms_community_id_name_unique').on(table.communityId, table.name)])

/** A Room Photo uploaded to a Room by `uploaderId`; its image is in object storage under `room-photos/{id}`. */
export const roomPhotos = pgTable('room_photos', {
  id: uuid('id').primaryKey().defaultRandom(),
  roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  uploaderId: uuid('uploader_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
})

/** A Room Message: text, a GIF, a Room Photo, or any of them, posted in a Room by a Community Member. */
export const roomMessages = pgTable('room_messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  roomId: uuid('room_id').notNull().references(() => rooms.id, { onDelete: 'cascade' }),
  authorId: uuid('author_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  /** Empty for a Room Message of only a GIF or a Room Photo. */
  text: text('text').notNull(),
  /** Giphy's id of the Room Message's GIF. */
  gifId: text('gif_id'),
  roomPhotoId: uuid('room_photo_id').references(() => roomPhotos.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [index('room_messages_room_id_created_at_idx').on(table.roomId, table.createdAt, table.id)])

/** A Community Member a Room Message @mentions. */
export const roomMessageMentions = pgTable('room_message_mentions', {
  roomMessageId: uuid('room_message_id').notNull().references(() => roomMessages.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
}, (table) => [primaryKey({ columns: [table.roomMessageId, table.userId] })])

/** A Block: `blocker_id` keeps `blocked_id` from seeing their profile, commenting on their Events and inviting them. One per pair. */
export const blocks = pgTable('blocks', {
  blockerId: uuid('blocker_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  blockedId: uuid('blocked_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.blockerId, table.blockedId] }),
  index('blocks_blocked_id_idx').on(table.blockedId),
])

/** An Opt-Out: `user_id` gets no more invites to the Events `host_id` hosts. One per pair. */
export const optOuts = pgTable('opt_outs', {
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  hostId: uuid('host_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.hostId] }),
])

/** A City Explore can be switched to: a name and the coordinates of its centre. */
export const cities = pgTable('cities', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull().unique(),
  latitude: doublePrecision('latitude').notNull(),
  longitude: doublePrecision('longitude').notNull(),
})

/**
 * A Collection, defined by seed rules: the Public Events of its city that carry all its `tags`,
 * start within `starts_on`..`ends_on` and cost at most `max_price_cents`. A rule left `null` does not apply.
 */
export const collections = pgTable('collections', {
  id: uuid('id').primaryKey().defaultRandom(),
  title: text('title').notNull().unique(),
  cityId: uuid('city_id').notNull().references(() => cities.id, { onDelete: 'cascade' }),
  tags: text('tags').array().notNull().default(sql`'{}'::text[]`),
  startsOn: date('starts_on'),
  endsOn: date('ends_on'),
  maxPriceCents: integer('max_price_cents'),
})
