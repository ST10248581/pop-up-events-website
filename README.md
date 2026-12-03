# pop-up-events-website
Pop Up Events official website and booking platform

---

# Work Plan

Steps to get the site running and finish the brief. The tasks run from the quickest and simplest to the most complex. Finish each phase before starting the next, because later phases depend on earlier ones.

**Stack:** React 18 + Vite 6 front end, Supabase for auth, database and storage.

---

## Phase 0: Access & setup (before any code)

- [ ] 1. Get admin access to the client's Supabase project (Owner or Developer role).
- [ ] 2. In Supabase, open **Project Settings → API** and copy the Project URL and the anon key.
- [ ] 3. Copy `.env.example` (now in the project root) to `.env`. Fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- [ ] 4. Make sure `.env` is listed in `.gitignore`.
- [ ] 5. Run `npm install`.
- [ ] 6. Export the existing database schema, for example with `npx supabase db dump --schema public > supabase/schema.sql`, and commit it so the database is tracked in the repo.
- [ ] 7. Apply the migrations waiting in `supabase/migrations/`, oldest first: `20261130000000_events.sql` (Phase 3), then `20261201000000_vendor_photos_and_stalls.sql` (Phase 4), then `20261202000000_orders_and_tickets.sql` (Phases 5 and 6).

---

## Phase 1: Fix what's broken (quick wins, under 1 day)

### 1.1 Fix the build-breaking syntax error (5 min)
- [x] In `src/AdminDashboard.jsx`, replace lines 35–45 with one call:
  ```js
  const { error } = await supabase.rpc('review_vendor_application', {
    application_id: id,
    decision,
    notes: notes[id] || null,
  })
  ```
- [x] Remove the `console.log` on line 45.
- [x] Run `npm run build` and confirm it passes.
- [x] Run `npm run dev` and confirm the homepage loads.

### 1.2 Remove debug output from the homepage (5 min)
- [x] Delete the "Logged-in user / Account role" block in `src/App.jsx` (around lines 162–166), along with the unused `connectionStatus` state.

### 1.3 Small cleanups (15 min)
- [x] Run `npm uninstall lucide-react`, or start using it for icons.
- [x] Fix the logo: `public/logo.png` was an empty 2-byte file, so the real logo was copied over it and the duplicate `Pop up events logo.png` was deleted.
- [x] Point the "Find Out More" event buttons somewhere real. For now they open an email enquiry with the event name in the subject, until Phase 3.
- [x] Move `.env.example` from `src/` to the project root.

### 1.4 Logout & navigation (1–2 hrs)
- [x] Add a styled logout button to a shared header that shows whenever a user is logged in.
- [x] Fix the admin and vendor dashboard nav links so they no longer point at hidden sections.
- [x] Hide the Login and Register forms once the user is logged in.
- [x] Style the vendor and admin dashboards to match the site (cards, buttons, text areas).
- [ ] Test all of the above with real admin, vendor and customer accounts once Supabase is connected (Phase 0).

### 1.5 Basic screens for customers and pending vendors (1–2 hrs)
- [x] Customer, logged in: show a simple "My Account" page with a placeholder for "My Tickets" (filled in during Phase 5).
- [x] Vendor, pending or declined: show the application status and any admin notes instead of sending them to the homepage.
- [ ] Test with real accounts once Supabase is connected. The lookup assumes `vendor_onboarding_applications.user_id`, and the notes column is read as `admin_notes`, `review_notes` or `notes`; confirm both in 1.6. Until then, preview the screens in dev with `?preview=customer`, `?preview=pending`, `?preview=declined` or `?preview=vendor` (approved vendor).

### 1.6 Check that database field names match (1–2 hrs)
- [ ] Compare the columns in `vendor_onboarding_applications` with what the code reads and writes.
- [x] Known mismatch: signup saves `business_email` and `business_description`, but the admin screen reads `email` and `description`. Pick one set of names and update the code or the database to match. (Code side done: standardised on `business_*`.)
- [ ] Once the schema is exported, confirm the table uses `business_email` / `business_phone` / `business_description`, then remove the fallback to the old names in `applicationDetails()` in `src/AdminDashboard.jsx`.
- [ ] Check the `vendor_profiles` table that the vendor dashboard reads and writes (all access is now in `src/vendorProfile.js`). It's not mentioned elsewhere in this plan, and it uses `email` / `phone` / `description`.
- [ ] Check that the signup trigger creates the `profiles` row and the application row.
- [ ] Test the full flow: register as a vendor, then the admin approves, then the vendor sees the approved dashboard.

### 1.7 Lock down security (half a day)
- [ ] Enable row-level security (RLS) on every table.
- [ ] `profiles`: users can read and update only their own row and **cannot change their own `role`**.
- [ ] `vendor_onboarding_applications`: vendors can read only their own application; only admins can read all of them or update any.
- [ ] `review_vendor_application` RPC: add a check inside the function that the caller is an admin, using `SECURITY DEFINER` and a role check. The `public.is_admin()` helper from the Phase 3 migration can be used for this.
- [ ] Test with a non-admin account that you can't read other users' data or approve yourself.

### 1.8 Deploy (1 hr)
- [ ] Connect the repo to Vercel or Netlify.
- [ ] Add the two `VITE_` environment variables in the hosting dashboard.
- [ ] Add the live URL to Supabase **Auth → URL Configuration** (Site URL and Redirect URLs).
- [ ] Confirm that the live site builds and that login works.

**End of Phase 1:** the existing features work, are secure and are live.

---

## Phase 2: Account basics (1–2 days)

### 2.1 Real page routing
- [x] Run `npm install react-router-dom`.
- [x] Create routes: `/`, `/login`, `/register`, `/account`, `/vendor`, `/admin`, `/events`, `/events/:id`.
- [x] Add route guards so `/admin` is for admins only, `/vendor` for vendors only and `/account` for logged-in users.
- [x] Add a rewrite rule on the host so deep links don't return 404. Both `vercel.json` and `public/_redirects` (Netlify) are in place; delete whichever one isn't used once the host is chosen in 1.8.

### 2.2 Password reset
- [x] Add a "Forgot password" link that calls `supabase.auth.resetPasswordForEmail`. (The link on `/login` opens `/forgot-password`.)
- [x] Add a `/reset-password` page that calls `supabase.auth.updateUser({ password })`.
- [ ] Add `<live site>/reset-password` and `http://localhost:5173/reset-password` to Supabase **Auth → URL Configuration → Redirect URLs**, then test the full flow with a real account. Until then, preview in dev: without `.env`, `/forgot-password` shows the "email sent" screen, and `/reset-password?preview=customer` shows the new-password form.

### 2.3 Auth emails
- [ ] Customise the Supabase email templates (confirm signup, reset password) with the Pop Up Events branding.
- [ ] Set up a custom SMTP provider such as Resend, Postmark or SendGrid, because Supabase's built-in email has strict rate limits.

---

## Phase 3: Markets & events (2–3 days)

Built offline while Supabase is unavailable. All data access goes through `src/events.js`. In dev, when there's no `.env` or a `?preview=` is set, it uses in-memory sample events from `src/mockEvents.js` (edits last until you reload). Production builds always use Supabase, and the sample data is left out of the bundle.

### 3.1 Database
- [x] Write the migration `supabase/migrations/20261130000000_events.sql`: the `events` table with `id`, `title`, `description`, `venue`, `start_at`, `end_at`, `image_url`, `ticket_price`, `ticket_capacity`, `stall_price`, `stall_capacity`, `status` (draft/published/cancelled), `created_at`. It also adds `category` (shown on the event cards) and `updated_at`, plus checks for non-negative prices/capacities and an end time after the start.
- [x] RLS (in the migration): anyone can read published **and cancelled** events, so old links show a cancellation notice instead of a 404. Only admins can read drafts or insert, update or delete. Admin checks use a new `public.is_admin()` helper that 1.7 can reuse.
- [x] Storage bucket `event-images` (in the migration): public read, admin write, JPG/PNG/WebP up to 5 MB.
- [ ] **Apply the migration** once Supabase is connected (SQL editor, or `npx supabase db push`). Before running it, check that the project doesn't already have an `is_admin()` function or `events` table that it would clash with.
- [ ] Test RLS: logged out and as a customer you see only published/cancelled events and can't write; as an admin you can do everything, including uploading images.

### 3.2 Admin event management
- [x] Add an admin page to list all events: `/admin/events`, also in the admin nav as "Manage Events".
- [x] Add a create/edit form with all the fields above, including image upload to `event-images` (`/admin/events/new` and `/admin/events/:id/edit`).
- [x] Add publish, unpublish and cancel actions, plus "Reopen as draft" for cancelled events.
- [ ] Test against the real database, including image upload. Until then, preview with `?preview=admin` (e.g. `http://localhost:5173/admin/events?preview=admin`).

### 3.3 Public event pages
- [x] Replace the hard-coded "Coming Soon" cards on the homepage with the next 3 published events from the database, plus a "See All Events" button.
- [x] Add an `/events` list page showing published events that haven't finished yet, soonest first.
- [x] Add an `/events/:id` detail page showing the description, date, time, venue, image, ticket price and stall price, with a "Buy tickets" button for Phase 5. Cancelled events show a notice, and drafts are only visible to admins.
- [ ] Once the migration is applied, add the real events through the admin page. Until then the live site shows "New events are coming soon" on the homepage.

---

## Phase 4: Vendor photos & stall booking (3–4 days)

Built offline while Supabase is unavailable, in the same way as Phase 3. Everything is in one migration, `supabase/migrations/20261201000000_vendor_photos_and_stalls.sql`. Data access goes through `src/vendorPhotos.js`, `src/stallBookings.js` and `src/vendorProfile.js`. In dev, without `.env` or with a `?preview=`, they use in-memory sample data from `src/mockVendorData.js`. Production builds always use Supabase, and the sample data is left out of the bundle.

Preview links (`npm run dev`):
- Approved vendor (profile, photos, stall booking): `http://localhost:5173/vendor?preview=vendor` and `/vendor/stalls?preview=vendor`
- Applicant adding photos: `http://localhost:5173/vendor?preview=pending`
- Admin review with photos: `http://localhost:5173/admin?preview=admin`
- Admin stall bookings: `http://localhost:5173/admin/events?preview=admin`, then **Stall Bookings** on an event

Assumptions to confirm in 1.6: an approved vendor is a `profiles` row with `role = 'vendor'`, and `vendor_id` columns point at the vendor's login (`auth.users.id`), not at a `vendor_profiles` row.

- [ ] **Apply the migration** after the Phase 3 one (it uses `events`, `is_admin()` and `set_updated_at()` from it).

### 4.1 Product photo uploads
- [x] Create a private Storage bucket `vendor-photos`. Vendors can upload only to their own folder (`{user_id}/...`); admins can read everything. (JPG/PNG/WebP up to 5 MB, enforced by the bucket.)
- [x] Create a `vendor_photos` table: `id`, `vendor_id`, `storage_path`, `caption`, `created_at`. RLS lets vendors manage only their own rows, admins can read and delete any, and a trigger caps each vendor at 12 photos.
- [x] Add an upload UI to the vendor application/dashboard that accepts multiple images and limits file type and size (5 MB max). It's on the approved-vendor dashboard and on the "under review" status page, so applicants can add photos for the admin review.
- [x] Show a gallery on the vendor dashboard with a delete option.
- [ ] Test against the real database: upload, view and delete as a vendor, and check that a vendor can't see another vendor's photos.
- [ ] Optional: let vendors add or edit captions. The column exists, but there's no screen for it yet.

### 4.2 Admin review shows photos
- [x] In the admin application review, show each vendor's photos using signed URLs (valid for 1 hour). This relies on `vendor_onboarding_applications.user_id` (see 1.6).
- [ ] Add a notes field and approve/decline buttons (these already exist; check they still work). They're unchanged and still work in preview; test them against the real database.

### 4.3 Application status notifications
- [ ] Email the vendor when their application is approved or declined, using a Supabase Edge Function or database webhook plus the SMTP provider from 2.3.

### 4.4 Stall booking
- [x] Create a `stall_bookings` table: `id`, `event_id`, `vendor_id`, `status` (requested/confirmed/cancelled), `paid` (bool), `created_at`. It also has `updated_at`, and each vendor can hold only one active booking per event.
- [x] Enforce in the database (RLS or a trigger) that **only approved vendors** can create a booking. Vendors can't write to the table directly: they go through the `book_stall` and `cancel_stall_booking` functions, and a trigger checks every insert or reopen (approved vendor, published event that hasn't finished, stall capacity set).
- [x] Enforce stall capacity per event so no booking can go over `stall_capacity`. Requested and confirmed bookings both count. The trigger locks the event row, so two vendors can't both take the last stall at the same moment.
- [x] Vendor UI: an event list with a "Book a stall" button, and a "My bookings" list (`/vendor/stalls`, "Book a Stall" in the nav). It shows stalls left, and vendors can cancel a request until it's confirmed; after that they contact the team.
- [x] Admin UI: stall bookings for each event, with the option to confirm or cancel (`/admin/events/:id/stalls`, linked from Manage Events). It also has mark paid/not paid for manual payments, and reopen for cancelled bookings.
- [ ] Test against the real database: book as an approved vendor, try booking as a pending vendor (should fail), fill an event to capacity, and confirm, cancel and mark paid as an admin.
- [ ] Optional: stall fee payment, which reuses the Phase 5 payment flow. Until then, admins use "Mark Paid".

---

## Phase 5: Ticket sales & payments (4–6 days, the most complex)

The parts that don't depend on the payment provider (5.2, the "My Tickets" page in 5.5, and all of Phase 6) were built offline while Supabase is unavailable, in the same way as Phases 3 and 4. The database side is in `supabase/migrations/20261202000000_orders_and_tickets.sql`, and data access goes through `src/tickets.js`. In dev, without `.env` or with a `?preview=`, it uses in-memory sample tickets from `src/mockTickets.js`. Production builds always use Supabase, and the sample data is left out of the bundle. The migration was tested against Postgres 17 (PGlite, with stand-ins for Supabase's `auth` and `storage` schemas), covering RLS, issuing tickets twice for the same order, every scan result and refunds.

Preview links (`npm run dev`):
- Customer tickets: `http://localhost:5173/account?preview=customer`
- Ticket scanner: `http://localhost:5173/scan?preview=admin`. Pick "The Treasure Patch Market", then type `TREA-SURE-2345` (valid once, then already used), `USED-TKET-2345` (already used), `KDSD-AYXX-2345` (wrong event) or `CANC-LLED-2345` (void). The camera also works on `localhost`: point it at a QR code from the customer preview on another screen.

- [ ] **Apply the migration** after the Phase 3 one (it uses `events`, `is_admin()` and `set_updated_at()` from it).

### 5.1 Choose a payment provider
- [ ] Confirm with the client which provider to use. **PayFast** or **Yoco** suits South Africa (ZAR); **Stripe** works if they're eligible.
- [ ] Create a merchant account and get sandbox/test keys.

### 5.2 Database
- [x] Create an `orders` table: `id`, `user_id`, `event_id`, `quantity`, `amount`, `status` (pending/paid/failed/refunded), `provider_ref`, `created_at`. It also has `provider`, `paid_at` and `updated_at`. Quantity is capped at 1–20 per order, and each provider reference can belong to only one order.
- [x] Create a `tickets` table: `id` (UUID), `order_id`, `event_id`, `user_id`, `code` (random and unguessable), `status` (valid/used/void), `used_at`, `used_by`. Codes are 12 characters with no look-alikes such as 0/O or 1/I, giving 60 random bits. They're shown as `7KQM-4TXR-9WHC` so they can be typed in by hand.
- [x] RLS: customers can read only their own orders and tickets; only the server (service role) can create tickets or mark them paid. Customers have no write access at all. Admins can read everything but change tickets only through `redeem_ticket` (Phase 6).
- [x] Refunding an order (`status = 'refunded'`) voids its unused tickets automatically.
- [ ] Test RLS against the real database: a customer sees only their own tickets, and another customer sees none.

### 5.3 Checkout (server side, never in the browser)
- [ ] Write a Supabase Edge Function `create-checkout` that:
  - checks the event is published and has capacity left
  - creates a `pending` order with the price taken **from the database, not the browser**
  - creates the payment session with the provider and returns the redirect URL
- [ ] Front end: add a quantity selector on the event page that calls `create-checkout` and sends the user to the payment page.
- [ ] Add success and cancelled return pages.

### 5.4 Payment confirmation webhook
- [ ] Write an Edge Function `payment-webhook` that:
  - verifies the provider's signature (or PayFast ITN validation)
  - marks the order `paid`; this must be safe to run twice
  - creates one `tickets` row per quantity, each with a unique code

  The last two steps are already in the database: after verifying the payment, the webhook only needs to call `issue_tickets_for_order(order_id, provider_ref)` with the service role. It locks the order, marks it paid, and creates the tickets only the first time, so repeat webhooks are harmless.
- [ ] Register the webhook URL in the provider dashboard.
- [ ] Test with sandbox payments, covering success, failure and a duplicate webhook.

### 5.5 Deliver tickets
- [x] Generate a QR code from each ticket's `code`, using the `qrcode` npm package (`src/TicketQR.jsx`). The QR code holds only the ticket code.
- [ ] Email the buyer their tickets after payment (QR image or a link to the tickets page).
- [x] Add a "My Tickets" page in `/account` showing each ticket's QR code, event and status (`src/MyTickets.jsx`). Upcoming tickets are grouped by event with a QR code each. Used tickets show the check-in time instead of a QR code, and past or cancelled ones are folded away under "Past and cancelled".
- [ ] Test with real tickets once 5.3 and 5.4 are done.

---

## Phase 6: Scanning tickets at the event (1–2 days)

Built offline alongside 5.2. See the preview links at the top of Phase 5.

- [x] Add an admin-only `/scan` page that uses the phone camera, with `html5-qrcode` (needs HTTPS, which the live site has). It's "Scan Tickets" in the admin nav (`src/AdminScan.jsx`). Pick the event, then tap Start Camera. The scanner library loads only when the camera starts, so it isn't in the main bundle.
- [x] Write an RPC `redeem_ticket(p_code, p_event_id)` (in the Phase 5 migration) that:
  - confirms the caller is an admin (there is no staff role yet; add one to `redeem_ticket` and the `/scan` route guard if gate staff shouldn't be full admins)
  - looks up the ticket by `code` and checks it belongs to the selected event. Codes are accepted in upper or lower case, with or without dashes.
  - marks it `used` with `used_at` and `used_by` in a **single update**, so the same ticket can't be scanned twice at once
  - returns clear results: ✅ valid, ⚠️ already used (with the time), ❌ invalid, wrong event (naming the right one) or void (refunded)
- [x] Show the result full-screen in green, amber or red, then go back to scanning. Green clears itself after 2.5 seconds, and amber or red waits for a tap. The phone vibrates where supported. The same QR code is ignored for a few seconds after a result, so a ticket still held up to the camera doesn't immediately show "already used".
- [x] Add a manual code entry fallback for damaged screens.
- [ ] Test on a real phone with tickets printed out and shown on screen.

---

## Phase 7: Admin reporting & legal (1–2 days)

- [ ] Admin dashboard: tickets sold and revenue per event, check-in count, stall bookings.
- [ ] Export attendees and vendors to CSV.
- [ ] Add Terms & Conditions, a Privacy Policy (POPIA-compliant for South Africa) and a Refund Policy, linked in the footer and at checkout.
- [ ] Final end-to-end test on the live site with real (small) payments, then switch the provider to live keys.

---

## Rough total

| Phase | Effort |
|---|---|
| 0–1 Setup & fixes | ~2 days |
| 2 Account basics | 1–2 days |
| 3 Events | 2–3 days |
| 4 Vendor photos & booking | 3–4 days |
| 5 Tickets & payments | 4–6 days |
| 6 Scanning | 1–2 days |
| 7 Reporting & legal | 1–2 days |
| **Total** | **~14–21 days** |
