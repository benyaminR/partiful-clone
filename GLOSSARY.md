# Partiful Clone

A social event-planning app: people create Events, invite Guests, collect RSVPs, and gather around Events in Communities.

## People

**User**:
A person with an account (email and password). Every participant in the app is a User.
_Avoid_: Account, member (unqualified), person

**Session**:
A signed-in User's proof of identity on one device: a short-lived access token and the refresh token that renews it. Log out ends only that Session.

**Profile**:
A User's first and last name, photo (shown as their avatar), birthday and phone number, set up right after sign up and editable later. Other Users see the name, photo and the birthday's month and day only; the birth year and phone number stay private.
_Avoid_: Account, bio

**Contact Matching**:
Finding which of a User's device contacts are Users, by comparing phone numbers normalised to E.164. Needs the contacts permission; the matched phone numbers are never shown.
_Avoid_: Contact sync, friend finder

**Contact Match**:
A User found by a User's latest Contact Matching, offered in their Invite Picker. Only who matched is kept, never a phone number, and the phone numbers of contacts who are not Users are never returned.
_Avoid_: Suggested friend, contact suggestion

**Host**:
The User who created an Event. Exactly one per Event; cannot be removed.
_Avoid_: Owner, creator, organizer

**Cohost**:
A User granted host powers on an Event, by the Host or another Cohost in Manage Hosts or by opening its Cohost Link: every host power except deleting the Event or removing the Host.
_Avoid_: Co-organizer, admin

**Manage Hosts**:
The Event Settings menu section listing an Event's Host and Cohosts, where a Host or Cohost adds a Guest as Cohost, turns Add Cohost Via Link on or off, and removes Cohosts. Nobody can remove the Host.
_Avoid_: Team, admins

**Add Cohost Via Link**:
The Manage Hosts switch that gives an Event a Cohost Link while it is on. Off by default.

**Cohost Link**:
An Event's custom-scheme link, `partiful-clone://cohost/{token}`, that makes whoever opens it a Cohost (once per User). It exists only while Add Cohost Via Link is on; turning it off retires the link for good, and turning it on again makes a new one.
_Avoid_: Invite link, admin link

**Guest**:
A User attached to an Event in any Guest Status. A Guest is always a signed-in User.
_Avoid_: Attendee, invitee

**Follow**:
A User's subscription to another User's upcoming Public Events, shown in the Following tab. There are no Organizations; every followable account is a User.
_Avoid_: Subscribe, friend, Org, Organization

**Follower**:
A User who Follows another User; in code, the User they Follow is the followee. A User's profile counts their Followers and the Users they Follow (the Following count). Never a Community Member.
_Avoid_: Subscriber, fan

**Profile Link**:
A User's custom-scheme deep link, `partiful-clone://u/{id}`, sent by Share profile. Any signed-in User who opens it sees that User's profile (after sign up or log in if needed), with a Follow button unless it is their own.
_Avoid_: Share link, user link

**Mutual**:
Another User who was Going to at least one of the same Events as you.
_Avoid_: Friend, connection

**Invite Picker**:
The screen behind Invite (on the Host Action Bar, or Invite Mutuals on the Event page for a Guest allowed to) listing the viewer's Mutuals and Contact Matches who are not yet the Event's Host, a Cohost or a Guest (a Contact Match who is also a Mutual is listed as a Mutual). Inviting one makes them Invited and sends them a Notification. Hosts and Cohosts always reach it; Going and Maybe Guests only while Allow Guests To Invite Mutuals is on.
_Avoid_: Friend picker, contact list

## Events

**Event**:
A gathering with a title, date, location and Guests, created by a Host.
_Avoid_: Party, invite, listing

**Cover**:
The image at the top of an Event or a Card, shown on its page (and an Event's on Home cards): a Poster from the library, a GIF, or an image its Host or author uploaded.
_Avoid_: Banner, header image, hero

**Poster**:
An original image in the bundled library a Host picks a Cover from, filed under one or more categories (Trending, Birthday, Thanksgiving, Holiday, …). Never Partiful's own artwork.
_Avoid_: Template, background

**Event Status**:
Where an Event is in its lifecycle: Draft, Published, or Cancelled. An Event is Past once its end time (or start + 6h) has passed.
_Avoid_: State

**Draft**:
An Event whose Event Status is Draft: saved by its Host but not yet Published, and visible only to its Host and Cohosts.
_Avoid_: Unpublished, private (for a Draft)

**Title Font**:
The Google Font an Event's title is set in, one of a fixed set (Classic, Eclectic, Fancy, Digital, Literary, Retro, Handwritten, Bold). Classic by default.
_Avoid_: Font style, typeface

**Theme**:
The background an Event's page is drawn on: one of a fixed set of originals, each a solid colour, a gradient or a texture. The editor can pick one at random.
_Avoid_: Skin, template

**Effect**:
An animated overlay played over an Event's page (Confetti, Snow, Hearts, Sparkles, Bubbles, Stars), or None, the default.
_Avoid_: Animation (as a name)

**Custom Field**:
A line of text a Host adds to an Event, with an icon from the icon picker and an optional URL, shown on the Event page in the order the Host put it.
_Avoid_: Attribute, tag, extra field

**Quick Chip**:
A button of the Event editor (+ Link, + Playlist, + Registry, + Dress code, + Food situation) that adds a preset Custom Field for the Host to fill in.
_Avoid_: Shortcut, preset button, chip (unqualified)

**Event Section**:
A titled piece of extra text under an Event's description, added with + New section and reorderable.
_Avoid_: Paragraph, text block

**Hosting**:
The Home tab listing the Events where the viewer is Host or Cohost, Drafts included.
_Avoid_: My events, organizing

**Host Action Bar**:
The floating bar of host controls a Host or Cohost sees on their Event's page: Edit, Blast, Pending, Invite and More. Guests never see it.
_Avoid_: Toolbar, admin bar

**Event Settings menu**:
The hub listing an Event's host settings sections (Manage Hosts, RSVP Options, Questionnaire, …), reached from the Host Action Bar's More. Only Hosts and Cohosts reach it.
_Avoid_: Preferences, options page

**More menu**:
The menu behind More on an Event page. Its Host and Cohosts reach it from the Host Action Bar and get Event Settings, Clone Event, View questionnaire responses, Add to calendar, Mute Event, Cancel Event (while Published) and, for the Host only, Delete Event. A Guest gets Add to calendar and Mute Event; any other viewer, Add to calendar.
_Avoid_: Overflow menu, actions menu

**Clone**:
A new Draft made from an Event by its Host or a Cohost (Clone Event in the More menu), who becomes the Clone's Host. It copies the Event's details, settings and content (Cover, Custom Fields, Event Sections, RSVP Options, Display & Privacy, Chip In, Questionnaire, Ticket Tiers, Auto-Reminders, unsent) but none of its Guests, Cohosts, Tickets, comments or photos.
_Avoid_: Duplicate, template

**Calendar File**:
An Event's `.ics` file, served by the API at `/e/{id}/calendar.ics` to anyone holding the link and never for a Draft, which Google Calendar, iCal and Outlook add. An Event without an end lasts 6 hours in it, and an address hidden until Going shows only its city. Add to calendar in the More menu adds the Event to the device calendar or shares this link.
_Avoid_: Calendar export, invite file

**Calendar Sync Feed**:
A User's personal `.ics` of the Events they are Going to or Hosting (as Host or Cohost), never a Draft, which Google Calendar, iCal and Outlook add and fetch again, so it follows their RSVPs. A Cancelled Event stays in it marked cancelled, and it shows every address in full. Served by the API at `/calendar-sync/{token}/calendar.ics`, whose secret token is the only proof of whose feed it is; Settings → Calendar Sync shows the URL and can regenerate it, which ends the old URL.
_Avoid_: iCal feed, calendar subscription, subscribe (for adding it)

**Calendar tab**:
The tab with a month grid of the viewer's Events (Cover thumbnails on their days), a Today shortcut, a month/list toggle and the filters Going, Hosting, Interested and Invites, which keep the Events matching any filter that is on. Selecting a day shows Your events, with + Add opening the Event editor on that date, and Events on this day.
_Avoid_: Planner, schedule

**Events on this day**:
The Calendar tab's list of the Published Public Events in the viewer's current Explore City on the selected day, past days included, each with an Interested star.
_Avoid_: Suggestions, nearby events

**Next Up**:
The Home tab listing the upcoming Published Events where the viewer is Going, Maybe, Host or Cohost.
_Avoid_: Upcoming (as the tab's name), my plans

**All**:
The Home tab listing every upcoming Event of the other tabs except Past (Hosting's Drafts included), each once, by date.
_Avoid_: Everything, feed

**Recently viewed**:
Home's quick-access row of the upcoming Published Events the viewer opened most recently, newest view first. Opening an Event's page records the view.
_Avoid_: History, recents

**My Communities row**:
Home's row of cards for the Communities the User belongs to, the ones they own first. Tapping a card opens its Community.
_Avoid_: groups, my groups

**Explore Near You card**:
Home's still preview of the Explore Near You map, for the City or Near me kept on the device, with its pins. Tapping it opens Explore.
_Avoid_: mini map

**Invites**:
The Home tab listing the upcoming Published Events where the viewer's Guest Status is Invited.
_Avoid_: Inbox, requests

**Following**:
The Home tab listing the upcoming Published Public Events hosted by the Users the viewer Follows, soonest first. Never a Private Event, even one the viewer is a Guest of.
_Avoid_: Subscriptions

**Past**:
The Home tab listing the Events that have ended (end time, or start + 6h if there is none) where the viewer was Going or is the Host, most recent first. Derived from the time, never stored as an Event Status.
_Avoid_: History, archive, ended (as the tab's name)

**Cancelled**:
An Event whose Event Status is Cancelled: its Host or a Cohost called it off. Its page stays viewable with a Cancelled banner, it accepts no RSVPs, and every Guest got a Notification. Distinct from deleting, which removes the Event.
_Avoid_: Called off, archived

**Visibility**:
Whether an Event is Private (reachable only by link, the default) or Public (discoverable in Explore, Search and Trending). A Private Event is never listed to a User who is not its Guest.
_Avoid_: Privacy (unqualified), audience

**Location Suggestion**:
A match OpenStreetMap (Nominatim) finds for what a Host types as an Event's location: a label, its coordinates and its city (the city, town or village it lies in, if Nominatim names one). Picking one stores the coordinates and city with the location; a location typed as free text has neither.
_Avoid_: Geocode result, place, autocomplete result

**Event Link**:
An Event's custom-scheme deep link, `partiful-clone://e/{id}`. Opening it shows the Event, after sign up or log in if needed; it creates no Guest.
_Avoid_: Invite link, share link

**Event Preview Page**:
The API's HTML page for an Event at `http://localhost:<port>/e/{id}`: title, date and cover with OG tags, so a shared link unfurls into a preview card, then a redirect into the app at the Event Link. It reveals no Draft. Copy link and the share sheet send this page's URL.
_Avoid_: Landing page, web page, link preview

**Guest List Preview**:
The Event page's summary of its Guests: a count per Guest Status and a stack of the Going and Maybe Guests' avatars the viewer may see per the Guest List Display.

**Guest List**:
The full list of an Event's Guests with their Guest Status and Plus Ones, opened from the Guest List Preview. Its Hosts see every Guest; everyone else sees the Guests the Guest List Display shows.
_Avoid_: Attendee list, roster

**Guest List Display**:
Who besides its Hosts may see an Event's Guest List: All Guests (every Guest but the Pending and Declined ones, which are for Hosts only), Going only, or Hosts only. All Guests by default.

**Hide Address Until Going**:
A Host's setting that shows an Event's location as only its city (nothing, for a free-text location) to every viewer but its Hosts and Going Guests, on the Event page, the Home tabs and the Event Preview Page.
_Avoid_: Secret location, private address

**Display & Privacy**:
The Event Settings screen where a Host or Cohost sets the Event's Visibility, Guest List Display and Hide Address Until Going. Both the Audience/Privacy and the Display & Privacy entries of the menu open it.

**Capacity**:
The maximum number of Going spots on an Event, Plus Ones included. Unlimited by default. A Host can't lower it below the spots Going Guests already take.
_Avoid_: Limit, max guests

**Date Poll**:
The dates, its Date Poll Options, that Guests vote on before the Host picks one; the Event shows "Date TBD" until then. A Host or Cohost chooses "Poll your guests" instead of a fixed date and adds 2 to 10 Date Poll Options; picking the winner sets the Event's date, posts a Date Poll Result Post and closes the Date Poll for good.
_Avoid_: Vote (as a name for the Date Poll itself), survey

**Date Poll Option**:
One date a Date Poll offers: a start and an optional end. Until the winner is picked the Event takes its soonest Date Poll Option's date, so it sorts and turns Past by it.
_Avoid_: Choice, candidate, slot

**Date Poll Vote**:
A User's mark on a Date Poll Option that works for them. Anyone who can see a Published Event votes on any of its Date Poll Options, and can change their votes until the winner is picked.
_Avoid_: Ballot, response

**Date TBD**:
What an Event shows in place of its date and time while its Date Poll has no winner. It has no Calendar File and sends no Auto-Reminders until then.

## RSVPs

**Guest Status**:
A Guest's relationship to an Event: Invited, Going, Maybe, Can't Go, Pending, Declined, or Waitlisted.
_Avoid_: RSVP state, response

**RSVP**:
A Guest's act of choosing Going, Maybe, or Can't Go.
_Avoid_: Reply, response

**Pending**:
A Guest Status for Users who asked to join an Event that requires approval and await a Host's decision.
_Avoid_: Requested, awaiting

**Require Guest Approval**:
An Event's setting under which an RSVP of Going or Maybe makes the Guest Pending, and the Host is notified. Approving gives the Guest the Guest Status their RSVP chose; declining makes them Declined. Either way the Guest is notified. Off by default.
_Avoid_: Approval mode, gated RSVP

**Approval Queue**:
The list of an Event's Pending Guests, longest Pending first, each with the Guest Status their RSVP chose, where a Host or Cohost approves or declines them. Opened from Pending on the Host Action Bar, whose badge counts the Pending Guests.
_Avoid_: Request list, approvals inbox

**Declined**:
A Guest Status for Users whose Pending request a Host rejected. Distinct from Can't Go, which the Guest chooses.

**Waitlisted**:
A Guest Status for Users who RSVP'd Going while the Event was at Capacity; see **Waitlist promotion** for how they become Going.

**Waitlist**:
An Event's line of Waitlisted Guests, earliest first, and the Host's toggle that turns it on. With it off, a Going RSVP beyond Capacity is turned away ("Event is full").
_Avoid_: Queue, backlog

**Waitlist promotion**:
Moving the earliest Waitlisted Guest who fits the free Going spots, Plus Ones included, to Going, with a Notification. Happens whenever spots free up: a Going Guest drops out or brings fewer Plus Ones, or the Host raises the Capacity.

**Plus One**:
An unnamed extra person a Guest brings; counts toward Capacity.
_Avoid_: Guest of guest, +1 guest

**Plus One limit**:
How many Plus Ones each Guest of an Event may bring, set by the Host; 0 turns Plus Ones off. Always say "Plus One limit", never bare "limit", which is an *Avoid* word for Capacity.

**Interested**:
A User's star on a Public Event. Not a Guest Status; it does not make the User a Guest.
_Avoid_: Saved, bookmarked, favorite

**Interested tab**:
The Home tab listing the upcoming Published Public Events the viewer starred Interested, soonest first.

**Timezone pills**:
The switcher on a Published Public Event's page that shows its date and time in the Event's timezone or, when it differs, the viewer's device timezone.

**RSVP Options**:
The Event Settings menu section where a Host or Cohost sets how an Event takes RSVPs: whether Maybe is offered, Allow Guests To Invite Mutuals, the RSVP Button Style and the RSVP Deadline.

**Allow Guests To Invite Mutuals**:
The RSVP Options switch that lets an Event's Going and Maybe Guests invite their Mutuals and Contact Matches from the Invite Picker, as its Hosts and Cohosts always can. Off by default.

**RSVP Button Style**:
How an Event's RSVP bar draws its Going / Maybe / Can't Go buttons: Classic (the default), Hearts or Emojis. Visual only.
_Avoid_: RSVP theme, button skin

**RSVP Deadline**:
The date and time after which an Event accepts no more RSVPs. The API's scheduler closes RSVPs once it passes, and the API refuses RSVPs after it even before the scheduler runs.
_Avoid_: Cutoff, RSVP expiry

**Questionnaire**:
Host-defined questions a Guest answers when RSVPing.
_Avoid_: Form, survey

**Question Kind**:
What a Questionnaire question asks for: Short Answer (a line of text), Long Answer (a paragraph), Multiple Choice (one of its choices) or Checkbox (any of its choices). A Host also marks each question required or not.
_Avoid_: Question type, field type

**Questionnaire Response**:
A Guest's answers to an Event's Questionnaire, given with an RSVP of Going or Maybe. Hosts and Cohosts view them per Guest and export them as CSV. Distinct from the RSVP itself.
_Avoid_: Submission, form entry

## Communities

**Community**:
A standing group of Users with Rooms, linked Events and shared photos, with a name, an avatar, a welcome description and an optional location shown as a badge. Private (the default: seen and joined only through its Community Invite Link or by being added) or Public (anyone can see and join it). Its page has Home, Events and Photos tabs.
_Avoid_: Group, club, hub

**Community Member**:
A User who belongs to a Community, with a role of Owner, Admin, or Member. The Owner is the User who created the Community: exactly one per Community, who can't be removed, leave, or lose the role. The Owner and Admins add and remove Community Members and make them Admins or Members; anyone but the Owner can leave.
_Avoid_: Follower (for a Community Member), subscriber

**Community Link**:
A Community's custom-scheme deep link, `partiful-clone://c/{id}`. Opening it shows the Community, after sign up or log in if needed, when the User may see it; it makes no Community Member.
_Avoid_: Invite link, share link

**Community Invite Link**:
A Community's Community Link carrying its invite token, `partiful-clone://c/{id}?invite={token}`, shown only to its Owner and Admins. Whoever opens it can see and join the Community, even a Private one.
_Avoid_: Cohost Link, share link

**Add members**:
The Owner's and Admins' way to grow a Community: share its Community Invite Link, or add one of their Mutuals straight away, who gets a Notification.
_Avoid_: Invite (unqualified)

**Room**:
A topic-based chat channel inside a Community, e.g. Announcements (Admins post only) or General. Every Community starts with those two; its Owner and Admins make more, each with its own name, where every Community Member posts. Anyone who can see the Community sees its Rooms; only Community Members read and post in them, and in Announcements only the Owner and Admins post.
_Avoid_: Channel, thread, chat

**Room Message**:
A message a Community Member posts in a Room: text, a GIF, a Room Photo, or any of them, with Mentions of other Community Members in its text. It appears live to everyone with the Room open; older ones are read a page at a time, newest first.
_Avoid_: Comment, chat message

**Room Photo**:
A photo from the author's library attached to a Room Message, kept in object storage. Uploaded to the Room before the Room Message is posted; only its uploader can attach it.
_Avoid_: Attachment, Comment Photo

**Linked Event**:
An Event attached to exactly one Community, visible to its Community Members who may RSVP without a separate invite. A Host or Cohost who is also the Community's Owner or an Admin links it in the Community section of the Event Settings menu (linking it to another Community moves it there), and any Host or Cohost unlinks it. Linking does not change its Visibility. The Community's Events tab lists its Linked Events, never a Draft (only the Public ones to a User who is not a Community Member), and its Photos tab gathers those Events' Photo Album photos. The Event page names a Private Community only to its Community Members and the Event's Hosts and Cohosts.
_Avoid_: Community event, attached event

**Linked Community**:
The one Community a Linked Event is attached to, as seen from the Event: its Event page names it ("Part of …"), and its Event Settings menu links or unlinks it.
_Avoid_: Parent community, event community

**Community Photo**:
A photo in a Community's Photos tab: a Photo Album photo of one of its Linked Events the viewer may see, shown with that Event's title, newest first.
_Avoid_: Room Photo (for a Photos tab photo), community album

## Discovery

**Collection**:
A curated, rule-based carousel of Public Events in one City, e.g. "NYE under $50". Its seed rule is the Tags its Events carry, a date range and a maximum price, any of which may be left out.
_Avoid_: Category, list, feed

**City**:
A place Explore can be switched to (seeded: New York, Hamm), with the coordinates of its centre. Always say "City" for the seeded place; an Event's `location_city` is only the name it shows.
_Avoid_: Town, region

**Tag**:
A word on a Public Event (e.g. `nye`, `show`) that a Collection's rule matches. Never a Custom Field.
_Avoid_: Label, category

**Trending**:
Public Events ranked by recent RSVPs and Interested stars over the last 7 days.

**Location Switcher**:
The row at the top of Explore where a User picks a City or Near me. The choice is kept on the device.
_Avoid_: City picker

**Explore Near You**:
The map on Explore: OpenStreetMap tiles with a pin for each upcoming Public Event of the selected City that has coordinates. Tapping a pin previews the Event, and tapping the preview opens its Event page.
_Avoid_: Event map

**Near me**:
The Location Switcher's choice that shows the City nearest the device's position. Needs the location permission.
_Avoid_: Current location

## Communication

**Blast**:
A message (text and an optional image) a Host or Cohost sends from the Host Action Bar to the Guests its Blast Recipients pick out. Each recipient gets a Notification, unless they muted the Event, and sees the Blast pinned on top of their Activity Feed, where they can reply to it (one level deep; its author gets a Notification). Only its recipients and the Event's Hosts and Cohosts ever see it.
_Avoid_: Broadcast, announcement

**Blast Recipients**:
Who a Blast goes to, picked by Guest Status: any of Going, Maybe, Invited and Waitlisted, or All (every Guest but the Pending and Declined ones). Fixed when it is sent: a Guest who reaches a picked Guest Status later does not get it. Its author never gets their own Blast.
_Avoid_: Audience, segment, mailing list

**Activity Feed**:
The chronological stream of updates, Comments, Photo Posts, Event Change Posts and Date Poll Result Posts on an Event, under the Blasts pinned on top of it for the viewer.
_Avoid_: Wall, timeline

**Comment**:
A post on an Event's Activity Feed by its Host, a Cohost or a Going or Maybe Guest, or a reply to one: text, a GIF, a Comment Photo, or any of them, with Mentions in its text. Replies are one level deep: a reply can't be replied to, and the Comment's author gets a Notification. Everyone else who can see the Event reads Comments only. New Comments appear live while the Event page is open.
_Avoid_: Message, wall post

**Photo Album**:
An Event's shared photos. Its Host, Cohosts and Going Guests upload photos from the library or camera; anyone who can see the Event views them in a grid and a full-screen viewer. A Host or Cohost deletes any photo, its uploader their own. Each photo uploaded posts a Photo Post to the Activity Feed.
_Avoid_: Gallery, photo wall

**Photo Post**:
The Activity Feed post a photo uploaded to the Photo Album makes; its author is the photo's uploader. It goes when the photo is deleted.

**Event Change Post**:
The Activity Feed post an edit makes when it changes a Published Event's date, time or location; its author is the Host or Cohost who made the edit, and it names what changed. Every other Guest gets one Notification per such edit. Other edits, edits of a Draft, and RSVPs post nothing.
_Avoid_: Auto-post, update post

**Date Poll Result Post**:
The Activity Feed post picking a Date Poll's winner makes on a Published Event; its author is the Host or Cohost who picked it, and it names the date. Every other Guest gets a Notification of the date.
_Avoid_: Auto-post, poll result

**Album Link**:
An Event's Photo Album's custom-scheme link, `partiful-clone://album/{id}`, sent by Share album link. Any signed-in User who opens it views the Photo Album (after sign up or log in if needed); it creates no Guest.
_Avoid_: Gallery link, share link

**Comment Photo**:
A photo from the author's library attached to a Comment, kept in object storage. Uploaded to the Event before the Comment is posted; only its uploader can attach it.
_Avoid_: Attachment, image post

**Mention**:
An @name in a Comment's text naming one of the Event's Hosts or a Guest its Guest List shows the author, picked from the composer's suggestions as they type @. Each mentioned User gets a Notification, except the author of the Comment replied to, whom the reply's Notification already tells. In a Room Message, an @name names another Community Member of the Room's Community, who gets a Notification.
_Avoid_: Tag, ping

**GIF**:
An animated image from Giphy, picked in the GIF picker for a Comment, a Room Message or a Cover. With no search the GIF picker shows popular GIFs (never "trending", which is Trending of Public Events). The GIF picker is hidden when the API has no Giphy key (`GIPHY_API_KEY`).
_Avoid_: Sticker, animation

**Notification**:
An entry in a User's in-app inbox (the Notification inbox), unread until the User opens it or marks all read; Home's unread badge counts the unread ones. Delivery is mocked; there is no push or email.
_Avoid_: Alert, push, message

**Mute**:
A Host's, Cohost's or Guest's choice (Mute Event in the More menu) to get no Notifications from one Event, until they unmute it. Distinct from an Opt-Out, which drops a Host's invites.
_Avoid_: Silence, snooze, unsubscribe

**Auto-Reminder**:
A Notification the API's scheduler sends on a Host's behalf before an Event starts: the RSVP Reminder or the Start Reminder. A Host or Cohost turns each on in the Event Settings menu (both off by default); each is sent once, only for a Published Event that has not started.
_Avoid_: Scheduled message, nudge, alert

**RSVP Reminder**:
The Auto-Reminder ("Remind to RSVP") that asks an Event's Invited and Maybe Guests to RSVP, 1 to 14 days before it starts (2 by default). Not sent once RSVPs are closed.

**Start Reminder**:
The Auto-Reminder ("Before the event") sent to an Event's Going Guests 1 to 72 hours before it starts (3 by default).

**Personal Reminder**:
The Notification a User asks for with Remind me on a Published Public Event's page, sent to them alone by the API's scheduler 1 hour before it starts. Set by the User, not the Host, so never an Auto-Reminder, and not a Guest Status. Sent once, only while the Event is Published, Public, has a date and has not started.
_Avoid_: Reminder (bare), alert

**Host card**:
The card on a Published Public Event's page that names its Host, opens their profile, and offers Follow / Following unless the viewer is the Host.

## Money

**Chip In**:
A self-reported per-person cost on an Event, Optional or Required (its Chip In Requirement, shown to Guests but never enforced), with an amount and a currency, paid outside the app via the Host's Chip In Handles. Never verified.
_Avoid_: Payment, fee, split

**Chip In Handle**:
The Host's username on Venmo, Cash App, PayPal or Revolut, shown on a Chip In; tapping it opens that app (or its website). At most one per app.
_Avoid_: Payment handle, payment link, account

**Paid Flag**:
A Guest's own "I paid" mark on an Event's Chip In, which they can set or clear; Hosts and Cohosts see who set it. Turning the Chip In off clears every Paid Flag on it. Never verified.
_Avoid_: Payment status, receipt, paid (unqualified)

**Ticket**:
A User's admission to a ticketed Event, obtained through a mock checkout against a Ticket Tier; grants Going.

**Ticket Tier**:
A named price and quantity of Tickets on an Event, priced in one currency (USD, EUR, GBP, CAD or AUD), defined by a Host or Cohost in the Tickets section of the Event Settings menu. Any Ticket Tier makes the Event ticketed. It is sold out once it has sold its quantity; its quantity can't drop below the Tickets it sold, and one that sold any can't be removed.
_Avoid_: Ticket type, price level

**Get tickets**:
What a ticketed Event's RSVP bar offers in place of Going: a modal to pick a Ticket Tier and a quantity (up to 10, and no more than it has left), then the mock checkout, which always succeeds, issues the Tickets and makes the buyer Going without a Host's approval, as long as they fit the Capacity.
_Avoid_: Buy now, purchase, payment

## Sharing

**Card**:
A lightweight shareable page with a Cover, title and message, drawn on a Theme under an Effect, and no RSVP. A User makes one from Your Cards on their Profile; only they can change it.
_Avoid_: E-card, digital invite

**Card Link**:
A Card's custom-scheme link, `partiful-clone://card/{id}`. Any signed-in User who opens it views the Card (after sign up or log in if needed).
_Avoid_: Share link

**Your Cards**:
The section of a User's own Profile listing the Cards they made, newest first, with the button to create one.

**Flyer**:
An image of an Event's Cover, title, date and a QR code of its Event Link, rendered for sharing or saving to photos.

## Safety

**Block**:
A User's barrier against another User: the blocked User can't see their profile (it answers as if they didn't exist), comment on (or reply to a Blast on) the Events they host, even as a Cohost, or invite them (the blocker drops out of their Invite Picker, and an invite to them is silently dropped). The blocker still sees the blocked User's profile, with Unblock; a blocked User may Block back. Nobody Blocks themselves.

**Opt-Out**:
A User's choice to stop receiving invites from a specific Host: any invite to an Event that Host hosts, whoever sends it, is silently dropped, with no Guest record and no Notification. Taken from the Event page of an Event the User is Invited to; nobody opts out of themselves.
_Avoid_: Unsubscribe, mute

**Block List**:
Settings → Block List: the Users the signed-in User Blocks, by display name, each with Unblock.

**Opt-Out List**:
Settings → Opt-Out List: the Hosts the signed-in User opted out of, by display name, each with Remove, which takes their invites again.

**Device Settings**:
The Accessibility (Reduce Motion, Larger Text), Language and App Icon settings, kept on the device only, across app restarts. In v1 they change nothing.

**Search**:
The global search with All, Events and People tabs. Events lists upcoming Published Public Events matching the text in title, description or location, each with an Interested star; People lists any User matching it by name, Mutuals first, each with Follow. Blocked Users (either way) and Private Events never appear.
_Avoid_: Find, lookup
