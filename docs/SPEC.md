# Partiful Clone — Product & Technical Spec

Status: **Accepted scope (v1)** · Last updated: 2026-12-20

An unofficial, non-commercial learning clone of the Partiful event-planning app, built as a React Native (Expo) app with a local TypeScript backend. It is derived from a screen recording of the real app; video timestamps (`@mm:ss`) point back to that recording.

Domain vocabulary is defined in [`GLOSSARY.md`](../GLOSSARY.md) and capitalised terms below (Event, Guest, Host, Cohost, Guest Status, Blast, …) carry exactly that meaning. Architectural decisions live in [`docs/adr/`](./adr/).

---

## 0. Scope at a glance

| # | Module | In v1 | Notes |
|---|--------|:----:|-------|
| 1 | Onboarding & Auth | ✅ | Email + password instead of phone/OTP |
| 2 | Event Creation & Customization | ✅ | Original fonts/themes/effects/posters |
| 3 | RSVP Options, Questionnaire & Host Settings | ✅ | Auto-Reminders create mock Notifications |
| 4 | Event Page (Host & Guest) | ✅ | Ticketing is a mock checkout |
| 5 | Home Feed & Navigation | ✅ | |
| 6 | Communities | ✅ | Rooms are realtime (WebSocket) |
| 7 | Calendar | ✅ | |
| 8 | Explore & Search | ✅ | No "Orgs" tab (ADR-0004) |
| 9 | Profile & Settings | ✅ | Some settings are UI-only stubs |

### Global non-goals

- **Phone authentication / OTP / bot checks** — replaced by email + password.
- **Deployment and hosting** — everything runs locally (simulator + `docker compose`).
- **Real notification delivery** (push, SMS, email) — Notifications are in-app only (ADR-0003).
- **Real payments** — Chip In is self-reported; Ticket checkout is fake (ADR-0003).
- **Organizations** — not modelled in any form (ADR-0004).
- **Partiful's own assets** — no copied posters, fonts, illustrations or screenshots.

---

## 1. Architecture

### Stack (ADR-0001)

| Layer | Choice |
|---|---|
| Mobile app | Expo (latest SDK), Expo Router, TypeScript, React Query, Reanimated |
| API | Node + Fastify, `@fastify/websocket` |
| Data | Postgres via Drizzle ORM + migrations |
| Contracts | zod schemas in a shared package, used by API and app |
| Files | RustFS (S3-compatible; MinIO no longer publishes images) for covers, avatars, photos |
| Auth | Email + password (bcrypt), JWT access + refresh tokens stored in `expo-secure-store` |
| Jobs | In-process scheduler in the API (Auto-Reminders, RSVP deadline closing, Past transitions) |
| Local infra | `docker compose` (Postgres, RustFS) |
| Tests | Vitest integration tests against real Postgres; Maestro smoke flows for the app |

### Repository layout

```
/
├── apps/
│   ├── mobile/          # Expo app
│   └── api/             # Fastify API + scheduler + WS
├── packages/
│   └── shared/          # zod schemas, shared types, constants (fonts, themes, effects)
├── docs/
│   ├── SPEC.md
│   └── adr/
├── GLOSSARY.md
└── docker-compose.yml
```

### Realtime

- WebSockets for **Community Rooms** and the **live Activity Feed** on an open Event page.
- Everything else uses pull-to-refresh / refetch-on-focus.

### Third-party services

| Need | Choice | Without a key |
|---|---|---|
| GIFs | Giphy API (`GIPHY_API_KEY` in `.env`) | GIF picker is hidden |
| Location autocomplete | Nominatim (OSM) | Free-text location always allowed |
| Map | `react-native-maps` with OSM tiles | — |
| Device calendar | `expo-calendar` + API-served `.ics` | — |
| Contacts | `expo-contacts`, matched on phone number | — |

### Links (ADR-0005)

- Deep links: `partiful-clone://e/{id}`, `/c/{id}`, `/u/{id}`, `/album/{id}`, `/card/{id}`, `/cohost/{token}`.
- API serves `GET /e/{id}` as a minimal HTML preview card (OG tags) that redirects into the app.
- Opening any link while signed out → sign up / log in → continue to the target (ADR-0002).

---

## 2. Domain rules (cross-cutting)

These are the rules the API integration tests must cover.

### 2.1 Event Status

- `Draft → Published → Cancelled`. Drafts are visible only to Hosts/Cohosts.
- An Event is **Past** once `end_time` (or `start_time + 6h` if no end) has passed. Past is derived, not stored.
- Only Published, non-Past Events accept RSVPs.
- Cancelling: Event page remains viewable with a "Cancelled" banner; every Guest gets a Notification.
- Deleting: Host-only, removes the Event and all dependent data.

### 2.2 Guest Status

`Invited | Going | Maybe | Can't Go | Pending | Declined | Waitlisted`

- Opening an Event link creates no Guest record until the User acts; being explicitly invited creates `Invited`.
- **Require Guest Approval** on: an RSVP of Going/Maybe becomes `Pending`; Host/Cohost approves (→ requested status, subject to Capacity) or declines (→ `Declined`, Guest notified).
- **Capacity**: Going Guests + their Plus Ones ≤ Capacity. A Going RSVP that would exceed Capacity becomes `Waitlisted` if Waitlist is on, otherwise is rejected ("Event is full").
- **Waitlist promotion**: when a Going spot frees up, the earliest Waitlisted Guest (whose party fits) is promoted to Going and notified.
- **Maybe** can be disabled per Event; then only Going / Can't Go are offered.
- **Plus Ones**: per-Event limit (0–N). Each Plus One counts toward Capacity.
- **RSVP deadline**: after it passes, RSVPs are closed (the scheduler flips a flag; API also enforces it).
- **Interested** is a separate relation (User ↔ Public Event), never a Guest Status.
- Buying a **Ticket** sets the buyer to `Going`.

### 2.3 Permissions

| Action | Host | Cohost | Going/Maybe Guest | Other Guest / viewer |
|---|:-:|:-:|:-:|:-:|
| Edit Event, settings, Blast, approve, invite | ✅ | ✅ | – | – |
| Delete Event | ✅ | ❌ | – | – |
| Remove Host | ❌ | ❌ | – | – |
| Remove a Cohost | ✅ | ✅ | – | – |
| Comment / reply in Activity Feed | ✅ | ✅ | ✅ | read only |
| Upload to Photo Album | ✅ | ✅ | Going only | ❌ |
| Delete a photo | any | any | own | – |
| Invite Mutuals (if enabled) | ✅ | ✅ | ✅ | – |

### 2.4 Visibility & display

- **Visibility**: Private (link-only, default) or Public (Explore, Search, Trending, Calendar suggestions, Following).
- **Guest List Display**: all Guests / Going only / Hosts only.
- **Hide address until Going**: location shows only the city until the viewer is Going.
- Private Events never appear in Search, Explore, Following, or other Users' profiles.

### 2.5 Blocks & Opt-Outs

- A blocked User cannot see the blocker's profile, comment on the blocker's Events, or invite the blocker; both are hidden from each other in Search.
- Opt-Out of a Host: invites from that Host are silently dropped.

### 2.6 Notifications (mocked, ADR-0003)

Created as in-app inbox entries for: Blasts, Auto-Reminders, approval requests (to Hosts), approval decisions, waitlist promotion, Event cancellation, Event changes (date/time/location), replies and @mentions, Cohost invites, Community invites, Personal Reminders (Remind me). No delivery beyond the inbox.

---

## 3. Module specs

### 3.1 Onboarding & Authentication

**User stories**
- As a new User I can sign up with email + password and land in profile setup.
- As a returning User I can log in, stay logged in across app restarts, and log out.
- As a new User I can set up my profile and optionally grant contacts/notifications permission, then be nudged to create my first Event.

**Acceptance criteria**
- Splash / Get Started screen (@00:00) → Sign up / Log in.
- Sign up: email (unique, validated), password (min 8 chars), Terms consent checkbox required.
- Profile setup: first name + last name (required), photo from library/camera (optional, @00:40), birthday picker (optional, @01:20). Only birthday month+day is ever shown; year is private.
- Optional phone number field (used only for contact matching, never displayed).
- Contacts permission prompt (@01:00) — skippable; if granted, device contacts' phone numbers are matched against Users' phone numbers (normalised to E.164).
- Notifications permission prompt — UI only (mocked delivery).
- First-Event prompt — "Create your first event" or Skip.
- Session: JWT refresh keeps the User signed in; Log out clears tokens.

**Out of scope**: phone auth, OTP, WhatsApp/SMS codes, Cloudflare bot check, password reset by email (a dev-only reset script is acceptable).

### 3.2 Event Creation & Customization

**User stories**
- As a Host I can create an Event in a single scrolling editor and save it as a Draft or Publish it.
- As a Host I can make my Event look distinctive with a cover, title font, theme and effect.

**Acceptance criteria** (@01:40 editor overview)
- **Cover** (@02:00): searchable bundled poster library with category tabs (Trending, Birthday, Thanksgiving, Holiday, …); Posters / GIFs toggle (GIFs via Giphy); custom image upload.
- **Title & font**: ~8 font styles named Classic, Eclectic, Fancy, Digital, Literary, … (Google Fonts via `expo-font`).
- **Date & time**: date picker, start time, optional end date/time, timezone shown (device timezone, stored as UTC + IANA zone). Alternatively **Poll your guests** → Date Poll (see below).
- **Location**: Nominatim autocomplete; free text allowed; stores lat/lng when available.
- **Host nickname** (optional) and **Manage Hosts** (see 3.3).
- **Capacity**: Unlimited or a number; Waitlist toggle (@04:00).
- **Chip In** (@02:40, @03:20): Optional or Required, amount, currency selector (USD, EUR, GBP, CAD, AUD, …), payment handles (Venmo, Cash App, PayPal, Revolut) and an "unverified payments" notice.
- **RSVP deadline**: date + time.
- **Quick chips** (@02:20): + Link, + Playlist, + Registry, + Dress code, + Food situation — each adds a Custom Field preset.
- **Custom Field builder** (@03:40): label text, icon from an icon picker, optional URL.
- **Description** (multi-line) and **+ New section** (titled extra text sections, reorderable).
- **Theme** (@06:00): ~12 originals (solid, gradient, texture) + randomize button.
- **Effect**: ~6 Reanimated overlays (confetti, snow, hearts, sparkles, bubbles, stars) + none.
- Live preview: the editor renders the Event as Guests will see it.

**Date Poll**
- Host adds ≥ 2 date/time options; Guests vote on any options that work; Host picks a winner → sets the Event's date, posts to Activity Feed, notifies Guests. Until then the Event shows "Date TBD".

### 3.3 RSVP Options, Questionnaire & Host Settings

**Event Settings menu** (@06:20): Manage Hosts, RSVP Options, Chip In, Questionnaire, Audience/Privacy, Display & Privacy, Photo Album, Auto-Reminders, Tickets, Help/Support (static).

**Manage Hosts**: list Host + Cohosts; add Cohost from Mutuals; **Add Cohost Via Link** toggle generates a one-time-per-user link that grants Cohost on open; remove Cohost.

**RSVP Options** (@04:40)
- Accept RSVPs until deadline (toggle + date).
- Plus Ones limit (0 = off).
- Require Guest Approval ("Get on the list" mode) (@05:40 approval modal).
- Allow Guests to invite Mutuals.
- RSVP Button Style: Classic, Hearts, Emojis (visual only).
- Enable/disable Maybe.

**Questionnaire** (@05:00)
- Toggle on/off; questions of type Short Answer, Long Answer, Multiple Choice, Checkbox; required flag; reorder.
- Guests answer during RSVP; Hosts view responses per Guest and export CSV (share sheet).

**Auto-Reminders** (@05:20)
- "Remind to RSVP": N days before, to Invited + Maybe.
- "Before the event": N hours before, to Going.
- Executed by the API scheduler → mock Notifications.

**Audience/Privacy & Display**: Visibility and Guest List Display (2.4).

**Tickets**: define Ticket Tiers (name, price, currency, quantity). If any tier exists the Event is "ticketed" and the RSVP bar shows "Get tickets".

### 3.4 Event Page (Host & Guest)

**Host Action Bar** (@07:20, @09:00): floating bottom bar — Edit, Blast, Pending (count badge, opens approval queue), Invite, More.

**Blasts** (@08:40): compose text (+ optional image); audience by Guest Status (Going, Maybe, Invited, Waitlisted, All); creates Notifications for recipients and a pinned Activity Feed post visible to recipients; Guests may reply in the feed.

**Photo Album** (@07:20): upload from library or camera; grid view; full-screen viewer; Share album link (`/album/{id}`) viewable by any signed-in User. Permissions per 2.3.

**Activity Feed & Comments** (@07:00, @07:40)
- Chronological feed of: Comments, photo posts, Blasts, auto-posts (date/time/location changes, Date Poll result).
- Composer supports text, GIF, photo attachment, @mentions of Guests (notifies them).
- Replies one level deep. Live updates via WebSocket while the page is open.
- RSVP changes are not posted.

**Invite & Share**
- Share sheet with RSVP link + preview card; Copy link; Messages / WhatsApp / Email via native share.
- Invite from contacts (phone-matched Users) and from Mutuals → `Invited` + Notification.
- **Parti Flyer Generator**: renders cover, title, date, QR code to an image (`react-native-view-shot`) → share/save.

**More menu** (@08:20): Clone Event (copies everything except Guests, comments, photos; new Draft), View questionnaire responses, Add to calendar (@06:40: device calendar via `expo-calendar`, or `.ics` link for Google/iCal/Outlook), Mute event (no Notifications for this Event), Cancel Event, Delete Event (Host only).

**Guest view**
- RSVP bar with Going / Maybe / Can't Go (style per RSVP Button Style), Plus One stepper, Questionnaire sheet, Chip In card with handles and "I paid" toggle.
- Guest list preview: counts per status + avatar stack; full list respects Guest List Display (@11:20 restricted list).

**Public Event features** (@11:00, @13:40)
- Timezone switcher pills (Event zone vs. viewer zone).
- Remind me button (creates a reminder Notification before start).
- Host card with Follow button.
- RSVP / Interested bar; "Get tickets" modal for ticketed Events → fake checkout (choose tier & quantity → always succeeds → Ticket + Going).
- "Trending this week" carousel at the bottom.

### 3.5 Home Feed & Navigation

**Bottom tab bar**: Home, Calendar, Create (+), Explore (globe), Profile.

**Home** (@10:00, @10:20)
- Filter tabs:
  - **Next Up** — upcoming, viewer is Going/Maybe or Host/Cohost.
  - **Invites** — upcoming, viewer is Invited.
  - **Hosting** — viewer is Host/Cohost (includes Drafts).
  - **Interested** — Public Events the viewer starred.
  - **Past** — past Events the viewer was Going to or hosted.
  - **Following** — upcoming Public Events hosted by Users the viewer Follows.
  - **All** — union of the above except Past, by date.
- Recently viewed / upcoming quick-access list.
- My Communities cards row.
- "Explore Near You" map preview card → Explore.
- Create CTA.

### 3.6 Communities

**Create** (@09:20): name, avatar image, welcome description, Visibility (Private / Public), location (optional, shown as badge).

**Hub** (@09:40)
- Header: avatar, name, member count, location badge, Add members button (Owner/Admin; from Mutuals or invite link).
- Tabs: **Home** (welcome text, upcoming Linked Events, Rooms list), **Events** (upcoming + past Linked Events), **Photos** (photos from Linked Events' albums).

**Membership & roles**
- Owner (exactly one), Admin, Member. Owner/Admin manage members and Rooms.
- Private: join via invite link or being added. Public: anyone can join; listed in Search.

**Linked Events**
- An Event links to at most one Community; only a Host/Cohost who is also a Community Owner/Admin can link it.
- Community Members can see and RSVP to Linked Events without a separate invite. Linking does not change Event Visibility.

**Rooms**
- Default: **Announcements** (Admins post only) and **General** (all members). "+" creates more (Owner/Admin).
- Realtime chat over WebSocket: text, GIF, photo, @mentions; message history paginated.

### 3.7 Calendar

(@13:00)
- Month grid with Event cover thumbnails on dates; Today shortcut; month/list view toggle; filters (Going, Hosting, Interested, Invites).
- Selecting a day shows **Your events** (with "+ Add" → editor prefilled with that date) and **Events on this day**: Public Events on that date in the viewer's current Explore city, each with an Interested star.

### 3.8 Explore & Search

**Location switcher** (@10:40): pick a city (seeded list, e.g. New York, Hamm) or "Near me" (device location).

**Discovery feed** (@14:20)
- Curated **Collections** (seed-defined: title, city, rule on tags / date range / max price), e.g. "NYE with an open bar", "NYE under $50", "It's the holiday season", "See a show".
- **Trending** carousel: Public Events ranked by RSVPs + Interested in the last 7 days.
- **Explore Near You map**: OSM map with pins for Public Events in the current area; tap pin → Event preview.

**Global search** (@14:00)
- Tabs: **All, Events, People**.
- Events: Public Events only, matching title/description/location; each result has an Interested star.
- People: any User (Mutuals ranked first), with Follow button. Blocked Users never appear either way.
- Private Events never appear in any search result.

### 3.9 Profile & Settings

**Profile header** (@12:20): avatar, display name, birthday month, join date, Edit profile, Share profile (`/u/{id}`), Settings gear. Follower/following counts and Follow button when viewing others.

**Profile sections**
- Communities (owned / joined).
- Mutuals.
- Upcoming Public Events hosted (when viewing others).
- **Your Cards**: create a Card (cover from poster library or upload, title, message, Theme, Effect) → shareable `/card/{id}` page with no RSVP.

**Settings** (@12:40)

| Setting | Behaviour |
|---|---|
| Calendar Sync | Real: personal subscribable `.ics` feed URL of the User's Going/Hosting Events |
| Block List | Real (2.5): view/unblock |
| Opt-Out List | Real (2.5): view/remove |
| Log out | Real |
| Accessibility, Language, App Icon, Help, About | Stub screens; toggles persist locally but change nothing |

---

## 4. Data model sketch

Not final — the implementation plan refines this. Core tables:

- `users` (email, password_hash, first_name, last_name, avatar_url, birthday, phone_e164, created_at)
- `follows` (follower_id, followee_id)
- `blocks`, `opt_outs`
- `events` (host_id, status, title, font, cover, theme, effect, start/end, timezone, location_text, lat/lng, description, visibility, guest_list_display, hide_address, capacity, waitlist_enabled, plus_one_limit, requires_approval, maybe_enabled, rsvp_button_style, rsvp_deadline, allow_guest_invites, chip_in_*, community_id, cloned_from_id)
- `event_sections`, `event_custom_fields`
- `event_cohosts`, `cohost_links`
- `guests` (event_id, user_id, status, plus_ones, chip_in_paid, invited_by, status_changed_at, waitlist_position)
- `interests` (user_id, event_id)
- `date_poll_options`, `date_poll_votes`
- `questionnaire_questions`, `questionnaire_answers`
- `auto_reminders`
- `ticket_tiers`, `tickets`
- `feed_posts` (kind: comment | photo | blast | system; parent_id for replies), `mentions`
- `photos` (event_id, uploader_id, object_key)
- `blasts` (audience statuses) → `feed_posts`
- `notifications` (user_id, kind, payload, read_at)
- `event_mutes`
- `communities`, `community_members` (role), `community_invites`, `rooms`, `room_messages`
- `collections` (seed-defined rules), `cities`
- `cards`
- `event_views` (recently viewed)

---

## 5. Seed data

`pnpm seed` creates:
- ~20 Users with fixed test credentials (documented in `.env.example` / README), some with phone numbers to demo contact matching.
- 3–4 Public Communities with Rooms and messages.
- ~40 Public Events across New York and Hamm with coordinates, tags and prices (some ticketed, some with Chip In); a few Private Events among seeded Users.
- Guests in every Guest Status, comments, replies, photos, Blasts.
- Collections and Trending activity so Explore is populated.
- ~40 original/royalty-free posters across categories.

---

## 6. Testing

- **API**: Vitest integration tests against Postgres in Docker, focused on Section 2 rules — capacity & Plus Ones, waitlist promotion, approval flow, RSVP deadline, permissions matrix, Visibility/Guest List Display filtering, Blocks/Opt-Outs, search exclusions, Linked Event access.
- **Shared**: unit tests for zod schemas.
- **App**: Maestro smoke flows — sign up → create & publish Event → second User RSVPs via link → comment → Host Blast; create Community → chat in Room.

---

## 7. Video timestamp index

| Time | Screen |
|---|---|
| 00:00 | Splash / Get Started |
| 00:20 | Phone auth & OTP (replaced by email/password) |
| 00:40 | Profile photo |
| 01:00 | Contacts permission |
| 01:20 | Birthday picker |
| 01:40 | Event editor overview |
| 02:00 | Title fonts & cover |
| 02:20 | Quick chips & description |
| 02:40 | Chip In currency |
| 03:20 | Chip In amount & handles |
| 03:40 | Custom field & icon picker |
| 04:00 | Capacity, waitlist & privacy |
| 04:40 | RSVP options |
| 05:00 | Questionnaire builder |
| 05:20 | Auto-reminders |
| 05:40 | Guest approval modal |
| 06:00 | Theme & effect |
| 06:20 | Event settings menu |
| 06:40 | Add to calendar |
| 07:00 | Comment composer |
| 07:20 | Host bar & photo album |
| 07:40 | Threaded replies with GIF |
| 08:20 | More menu |
| 08:40 | Message Blasts |
| 09:00 | Published Event (host view) |
| 09:20 | Create Community |
| 09:40 | Community hub & Rooms |
| 10:00 | Home feed & Communities |
| 10:20 | Explore Near You & Create CTA |
| 10:40 | Location switcher |
| 11:00 | Public Event & ticketing bar |
| 11:20 | Restricted guest list |
| 12:20 | Profile & Cards |
| 12:40 | Profile settings |
| 13:00 | Calendar grid & daily agenda |
| 13:40 | Guest list & Trending carousel |
| 14:00 | Global search |
| 14:20 | Explore carousels & map |
