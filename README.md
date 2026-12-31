# Potomac24 Ecosystem Partner Portal

`portal.potomac24.com`: press-release submissions for the Potomac24 newsroom, with two access levels, partner organizations and an editorial review workflow.

- **Community contributors** submit as guests (no account) or with a free account. They have standard limits, and large media goes in as Google Drive, OneDrive or Dropbox links.
- **Ecosystem partners** (state agencies, universities, incubators, accelerators, EDOs) are invite-only. Each organization has a profile and several representatives (owner, admin, representative). Partners get higher limits, video uploads, a team dashboard and priority review.
- **Every submission** goes through the same editorial steps before publication: screening, review, approval, then publish. Approved posts are sent to WordPress as drafts.
- **All limits are configurable from the admin area.** The effective value is the access level's default, overridden by the organization's setting, overridden by the user's own setting.

## Run it

```bash
npm install
cp .env.example .env.local      # optional: works with nothing filled in
npm run dev                     # http://localhost:3100
```

On the first start the portal creates an embedded Postgres database in `.data/pglite` and fills it with demo data. Uploads are saved to `.data/uploads` and emails are logged in **Admin → Email outbox**. `npm run db:reset` wipes the local demo data.

The demo sign-ins are in `DEMO_ACCOUNTS.md`, a local file that git ignores. The portal never shows them.

## Demo script (about 10 minutes)

1. **Landing page (`/`)**: the two access levels and how review works.
2. **Guest submission (`/submit`, signed out)**: fill in a release and attach an image. A video is refused (guests use a cloud link), and a file over 10 MB is refused. Add a Drive link. After submitting you get a private tracking link.
3. **Partner (sign in as dana)**: the form has a "Submit as: Chesapeake Tech / Myself" choice, and the side panel shows the higher limits. Open **Organization** and invite `someone@gmail.com`: refused because of the domain rule. Invite `name@chesapeaketech.demo`: you get the invitation link. Open the link in a private window to accept it.
4. **Editor (sign in as editor)**: in the **Review queue**, partners appear first with a Priority badge. Open a submission to see the media preview and the cloud-link check (public or needs sign-in). Request changes, which requires a message; it is emailed and shown on the submitter's status page. Add an internal note.
5. **Admin (sign in as admin)**:
   - **Partner organizations → Add**: create "TEDCO" with domain `tedco.md` and invite its owner.
   - On the organization page, override one limit, for example 1 GB per file, just for that organization.
   - **Access levels & limits**: change the community defaults.
   - **Audit log**: shows every one of these changes.
   - **Integrations**: shows which services are connected.
6. Approve the guest submission, then **Publish**. Without WordPress keys this is simulated. With keys it creates a real WordPress draft.

## Architecture

```
Browser ──► Next.js 16 app (Vercel)  ── pages + API routes + server actions
              │  src/lib/*     business logic (limits, workflow, storage, orgs)
              │  src/db/*      Drizzle schema + migrations
              ├─► Supabase Postgres         (DATABASE_URL; PGlite locally)
              ├─► Cloudinary   images       (signed direct upload from the browser)
              ├─► Cloudflare R2 video, docs (presigned direct upload, no egress fees)
              ├─► WordPress REST            (approved → draft post, application password)
              ├─► Resend                    (emails; otherwise logged to the Outbox)
              └─► Cloudflare Turnstile      (guest bot check)
```

- **One service.** The UI and the API live in one Next.js app. The logic in `src/lib` doesn't depend on Next, so it can move into a separate `portal.potomac.api` later if a mobile app or other clients need it.
- **Uploads never pass through the server.** The server checks the limits, signs an upload, and then verifies the result:
  - R2: it reads the object's real size with a `HEAD` request.
  - Cloudinary: it checks the signature on Cloudinary's response.
  - Anything over the limit is deleted.

  With no storage keys set, a local-disk stand-in uses the same flow.
- **Routing by file type:**
  - images → Cloudinary
  - video and documents → R2
  - fallbacks: images R2 → local, video Cloudinary → local, documents local

  Override with `STORAGE_*_PROVIDER`.
- **Guests** get a random token. Only its hash is stored, and the token is part of their private tracking link. Guest submissions are rate-limited per IP.
- **Statuses:** draft → submitted → in review → changes requested ⇄ resubmitted → approved → published. A submission can also end as not accepted (declined) or withdrawn. Only editors move submissions forward, and every change is recorded in the timeline and the audit log.

## Look and feel

- **Themes** (`src/lib/theme.ts`, colours in `src/app/globals.css`): Potomac (default, the colours of potomac24.com), Claude and Dark (the site's dark mode). Fonts, square corners and the menu bar follow potomac24.com in every theme. The choice is kept in a cookie, so pages arrive in the right theme. To add one, add it to `THEMES` with an icon in `ThemeSwitcher.tsx`, then a `[data-theme="…"]` block in the CSS. Use tokens such as `bg-surface`, `bg-accent` and `text-ink`, not `bg-white`.
- **Tooltips**: add `data-tip="…"` to any element.
- **three.js** draws the sign-in backdrop and the tooltip background. It loads only when needed and holds still when the visitor prefers reduced motion.

## Going live

1. **Supabase.** Create a project and set `DATABASE_URL` to the transaction pooler (port 6543). Then run `npm run db:migrate`, which also inserts the demo data into an empty database. Delete the demo users after launch, or seed a clean database instead.
2. **Cloudflare R2.**
   - Create a bucket and an API token with "Object Read & Write".
   - Add a CORS rule for the portal's origin: allow PUT and GET, and the `Content-Type` header.
   - For permanent links in published posts, create a second bucket with a public custom domain and give the token access to it. Set `R2_PUBLIC_BUCKET` and `R2_PUBLIC_BASE_URL`. Media is copied there only when an approved submission is sent to WordPress. Never make the main bucket public.
3. **Cloudinary.** Set the cloud name and API key/secret. Uploads go into `CLOUDINARY_FOLDER`. To add a second account, set the `CLOUDINARY_2_*` values, and choose which account gets new uploads with `CLOUDINARY_ACTIVE` (1 or 2). Existing files stay where they are; keep both sets of keys.
4. **WordPress.** Create an Application Password for a user with the Editor or Author role. This needs WordPress 5.6 or later; check this on potomac24.com first. Set `WP_URL`, `WP_USER` and `WP_APP_PASSWORD`, and leave `WP_POST_STATUS=draft`.
5. **Email and bot protection.** Set the Resend key and verify the potomac24.com sending domain. Set the Turnstile keys.
6. **Vercel.** Import the project, add the environment variables, then set a long random `APP_SECRET`. Point a CNAME for `portal.potomac24.com` at Vercel. WordPress stays on Cloudways and is not changed.

## Not built yet (phase 2)

- Public organization profile pages on potomac24.com (the client decides later).
- Copying approved files out of partners' shared drives into Potomac24 storage with one click. For now, editors do this by hand.
- Password reset, login by email link, and two-factor sign-in for staff.
- A malware scan on uploaded documents (for example Cloudflare or VirusTotal), and removing location data from images that aren't stored on Cloudinary.
- Paid submissions, which the client said are not needed now.
