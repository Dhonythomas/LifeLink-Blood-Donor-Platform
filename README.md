# LifeLink – Smart Blood Donor Connection Platform

LifeLink connects people who need blood with registered, verified donors nearby. It is a complete full-stack
web app (not a prototype): React front end, Express API, SQLite database through Prisma, three role-based
dashboards, and a privacy-first design.

> **Medical notice.** Blood-group compatibility in LifeLink follows standard guidelines, but every match must be
> confirmed by a licensed blood bank or healthcare professional before any transfusion. LifeLink does not give
> medical advice and does not replace emergency care.

---

## Contents

1. [Features](#features)
2. [Tech stack](#tech-stack)
3. [Moving it to your PC](#moving-it-to-your-pc) and [Quick start](#quick-start)
4. [Demo accounts](#demo-accounts)
5. [npm scripts](#npm-scripts)
6. [Configuration](#configuration)
7. [Project structure](#project-structure)
8. [How it works](#how-it-works)
9. [Privacy and security](#privacy-and-security)
10. [API overview](#api-overview)
11. [Testing](#testing)
12. [Running like production](#running-like-production)
13. [Troubleshooting](#troubleshooting)
14. [Known limitations](#known-limitations)

---

## Features

**Everyone**
- Public home page with a blood-group compatibility explorer, "how it works", donor sign-up and emergency request sections
- Register, sign in and out, change password, edit account details
- In-app notifications (bell with unread count, mark as read, delete)
- Support page to report fake requests, fake profiles, harassment, misuse or privacy concerns

**Donors**
- Profile with blood group, date of birth, weight, city, neighbourhood, approximate location and travel radius
- Availability switch (pause or resume alerts)
- Compatible requests are matched automatically; accept or decline each one
- Optional consent to share a phone number when accepting (and a switch to withdraw it later)
- Eligibility rules (age 18–65, weight of at least 50 kg, 90 days between donations)
- Donation history with a monthly chart and the date they can donate again

**Recipients**
- Search donors by blood group (with or without compatible groups), city, distance, availability, eligibility and verification
- Create, edit, cancel and fulfil blood requests (patient, units, hospital, contact, urgency, needed-by time)
- Ask a specific donor to help with one of your requests
- Four-step progress tracker, plus the list of donors who responded
- Confirm each donation to complete the request

**Administrators**
- Dashboard with platform statistics and a "needs attention" list
- Analytics: registrations, requests, donations, demand against supply by blood group, outcomes, urgency, funnel and busiest cities (each chart has a table view)
- User management: search, filter, details, suspend, reactivate, delete
- Donor verification: approve, reject (with a required reason) or return to pending
- Request management: filter, flag, add an internal note, change status
- Complaint handling: respond, move to in review, resolve or dismiss (the reporter is notified)
- Activity log with search and filters

---

## Tech stack

| Layer | Technology |
|-------|-----------|
| Front end | React 19, Vite, Tailwind CSS 4, React Router, Recharts, Lucide React icons, Three.js (one 3D blood drop) |
| Back end | Node.js (22.12 or newer), Express 5, Zod validation |
| Database | SQLite (a single file) with Prisma ORM 7 and the better-sqlite3 driver adapter |
| Auth | bcrypt password hashes, JWT in an httpOnly cookie |

**No XAMPP, PHP or MySQL is needed.** The database is a file at `server/prisma/dev.db`.

### The 3D animation

Built with Three.js through `@react-three/fiber`, on desktop-width screens only. Dashboards stay flat on purpose, because they are for speed.

- **Home hero:** a glossy drop falls in from behind the header, lands on the card with a squash and a ripple, and the card bumps in response. The headline lines rise in one after another. The drop then wears the blood group you pick and turns towards your cursor. The sign-in and register side panel has a larger drop with the logo's pulse line.
- **Scroll story (below the hero):** a pinned 3D scene that plays as you scroll: a family needs A+ blood, nearby verified donors are alerted by a wave, one donor says yes and arcs across, and the request turns into a tick. Scrolling back rewinds it.
- **Performance and safety:** the 3D code is about 245 KB gzipped, loads on demand, and is never downloaded on phones or small screens. Rendering pauses when a scene is off screen. With "reduce motion" on, the drop holds still and the scroll story is skipped, and the written "How it works" section carries the same message. Without WebGL, or with data saver on, a flat SVG drop is shown instead.
- **Code:** `client/src/components/drop3d/` (`DropScene.jsx` for the drop, `StoryScene.jsx` and `ScrollStory.jsx` for the scroll story, `shared.jsx` for the shared shape, lighting and helpers). To remove it all, delete that folder and the `Drop3D` and `ScrollStory` uses in `Home.jsx` and `AuthShell.jsx`.

## Moving it to your PC

You can read and edit the files on a phone, but the app itself runs on a computer (Windows, macOS or Linux).

1. Copy `LifeLink-Blood-Donor-Platform.zip` to your PC (USB, cloud drive, email to yourself) and **extract it**. You get a folder named `lifelink`.
2. Install **Node.js 22.12 or newer** (the LTS version) from https://nodejs.org if `node -v` does not already show it. Close and reopen the terminal afterwards.
3. Open a terminal **inside the `lifelink` folder**. On Windows: open the folder in File Explorer, click the address bar, type `cmd` and press Enter (or right-click, *Open in Terminal*). In VS Code: *File > Open Folder*, then *Terminal > New Terminal*.
4. Run the two commands from the quick start below: `npm run setup`, then `npm run dev`.
5. Open http://localhost:5173 in your PC's browser.

To try it from your phone while it runs on the PC, connect both to the same Wi-Fi. Start the API with `npm run dev:server` in one terminal and the web app with
`npm run dev --prefix client -- --host` in another. Vite prints a "Network" address (for example `http://192.168.1.20:5173`). Open that address in the phone's browser.
If Windows asks about the firewall, allow access on private networks.

## Quick start

You need **Node.js 22.12 or newer** (check with `node -v`) and an internet connection for the first install.

```bash
# 1. open a terminal in the project folder (the one that contains this README)

# 2. install everything, create the database and load sample data
npm run setup

# 3. start the API and the web app together
npm run dev
```

Then open **http://localhost:5173**.

`npm run setup` installs the dependencies of the root, `server` and `client`, creates `server/.env` with a random
`JWT_SECRET`, generates the Prisma Client, creates the database tables and loads sample data. It is safe to
run again. It keeps an existing `.env`, but it reloads the sample data, which replaces everything in the database.

The API runs on http://localhost:4000. In development the web app proxies `/api` to it, so there is no CORS
setup to do.

---

## Demo accounts

Loaded by the seed script. The sign-in page also has quick-fill buttons for these.

| Role | Email | Password |
|------|-------|----------|
| Administrator | `admin@lifelink.test` | `Admin@12345` |
| Donor (verified, has history and pending requests) | `donor@lifelink.test` | `Donor@12345` |
| Donor (awaiting verification) | `pending.donor@lifelink.test` | `Donor@12345` |
| Recipient | `recipient@lifelink.test` | `Recipient@12345` |

More recipients (`recipient2@lifelink.test` to `recipient6@lifelink.test`) use the same password pattern
`Recipient@12345`. The sample data has 42 users, 35 donors in six Indian cities, 44 blood requests in every
status, 43 donations, 5 complaints and 200 activity entries. Hospitals and people are fictional.

> These accounts exist for demonstration only. Delete them, or run the seed on a fresh database, before any real use.
> Hide the quick-fill buttons with `VITE_SHOW_DEMO_LOGINS=false` (see `client/.env.example`).

### Suggested demo walk-through

1. Sign in as the **recipient**, open *New request*, choose B+ in Mumbai and submit. Compatible donors are notified.
2. Sign in as the **administrator**, open *Donor verification* and approve the pending donor.
3. Sign in as a verified **donor** whose blood group matches, open *Blood requests* and accept. Tick the box to share your phone number, or leave it off.
4. Back as the **recipient**, open the request. The donor appears; the phone number shows only if they consented. Mark the donation as done.
5. As the **administrator**, review *Analytics*, *Complaints* and the *Activity log*.

---

## npm scripts

Run from the project root unless stated.

| Command | What it does |
|---------|--------------|
| `npm run setup` | Install everything, create `.env`, set up the database and seed it |
| `npm run dev` | Start API (port 4000) and web app (port 5173) together |
| `npm run dev:server` / `npm run dev:client` | Start only one of them |
| `npm run build` | Build the React app into `client/dist` |
| `npm start` | Build, then serve the app and API together from http://localhost:4000 |
| `npm run db:seed` | Wipe the data and load the sample data again (refuses to run when `NODE_ENV=production` unless you add `--force`) |
| `npm run db:reset` | Delete the database, re-create the tables and reload the sample data |
| `npm run test:api` | Run the end-to-end API checks (needs the server running) |

Inside `server/` there are also `npm run db:studio` (Prisma Studio, a visual database browser),
`npm run db:migrate:dev` (create a new migration after editing `prisma/schema.prisma`) and `npm run db:init`
(apply the SQL migrations without the Prisma CLI, see [Troubleshooting](#troubleshooting)).

---

## Configuration

`server/.env` is created for you. The available settings, with the defaults in `server/.env.example`:

| Variable | Default | Meaning |
|----------|---------|---------|
| `NODE_ENV` | `development` | Set to `production` when deploying behind HTTPS |
| `PORT` | `4000` | API port |
| `DATABASE_URL` | `file:./prisma/dev.db` | SQLite file (relative to `server/`) |
| `JWT_SECRET` | generated | Signing key for login tokens. The server refuses to start without a strong one |
| `JWT_EXPIRES_IN` | `7d` | Login lifetime |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Browser origin(s) allowed to call the API, comma-separated |
| `BCRYPT_ROUNDS` | `12` | Password hashing cost |
| `RATE_LIMIT_MAX` | `600` | API requests per IP per 15 minutes |
| `AUTH_RATE_LIMIT_MAX` | `40` | Sign-in and register attempts per IP per 15 minutes |
| `DONATION_INTERVAL_DAYS` | `90` | Minimum gap between donations |
| `SERVE_CLIENT` | `true` | Serve `client/dist` from the API server (used by `npm start`) |

Secrets live only in `server/.env`. The browser never receives them, and `.env` is excluded from git.

---

## Project structure

```
lifelink/
├── package.json              root scripts (setup, dev, build, start)
├── client/                   React + Vite + Tailwind
│   └── src/
│       ├── pages/            public/, donor/, recipient/, admin/, shared/
│       ├── components/       ui/ (buttons, forms, tables, modals), layout/, charts/
│       ├── context/          auth, toast and app metadata providers
│       ├── hooks/            useFetch, useDebounce
│       └── lib/              api client, formatting, geolocation helpers
└── server/                   Express + Prisma + SQLite
    ├── prisma/               schema.prisma, migrations/, seed.js, dev.db (created by setup)
    ├── scripts/              setup, db-init, db-reset, api-smoke-test
    └── src/
        ├── routes/           URL maps per role
        ├── controllers/      request handlers
        ├── services/         matching, request lifecycle, notifications, response shapes
        ├── middleware/       authentication, validation, security, errors
        ├── validators/       Zod schemas
        └── lib/              blood compatibility, eligibility, geo, constants, utilities
```

Data model (`server/prisma/schema.prisma`): `User`, `DonorProfile`, `BloodRequest`, `RequestMatch`
(the link between a request and a donor, including consent), `Donation`, `Notification`, `Complaint`, `ActivityLog`.
SQLite has no enum type, so enum-like columns are strings checked in code (`server/src/lib/constants.js`).

---

## How it works

**Matching.** When a request is created, LifeLink notifies donors who are verified, available, medically eligible
today, compatible with the patient's blood group, and either inside their own travel radius (distance calculation) or in the
same city. An exact blood-group match ranks first, then distance. The number of donors alerted depends on urgency
(15 normal, 25 urgent, 40 critical).

**Request lifecycle.** `OPEN` → `IN_PROGRESS` (a donor accepted) → `FULFILLED`. Requests can also be `CANCELLED`
or `EXPIRED` (a background job closes overdue requests every 15 minutes).

**Compatibility.** Red-cell compatibility is defined once in `server/src/lib/blood.js` and exposed to the front end
through `/api/meta`, so the two always agree.

---

## Privacy and security

Privacy rules (these are tested):
- **No exact home addresses.** Donors give a city and an optional neighbourhood. Any coordinates are rounded to about 1 km, shown only to the donor themself, and recipients only ever see a distance band such as "Within 10 km".
- **Contact only with consent.** A donor's phone number is revealed to a recipient only when the donor ticked "share my number" while accepting, and the donor can withdraw it. Recipients' contact details are revealed to a donor only after the donor accepts.
- **Minimal names.** Donors appear to recipients as "First L.".
- **Verification.** Only admin-verified donors are matched or appear in search.

Security measures:
- Passwords hashed with bcrypt; password rules enforced on the server
- JWT stored in an httpOnly, SameSite=Lax cookie (and never in `localStorage`)
- Role-based access control on every route, with separate donor, recipient and admin permissions
- Server-side validation of every body, query and parameter with Zod; unknown fields are stripped
- Helmet security headers, CORS allow-list, an Origin check on state-changing requests, global and stricter sign-in rate limits
- Consistent error format that never leaks stack traces or database details
- Suspended users are blocked at sign-in and on every request
- Admin actions are written to the activity log; administrators cannot suspend or delete administrators or themselves

---

## API overview

All routes are under `/api`. Errors look like `{ "error": { "message": "…", "fieldErrors": { "field": "…" } } }`.

| Area | Routes |
|------|--------|
| Public | `GET /health`, `GET /meta`, `GET /public/stats` |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/logout`; `GET /auth/me`; `PATCH /auth/account`; `POST /auth/change-password` |
| Shared | `GET /notifications`, `GET /notifications/unread-count`, `POST /notifications/read-all`, `PATCH /notifications/:id/read`, `DELETE /notifications/:id`; `POST /complaints`, `GET /complaints/mine` |
| Donor | `GET /donor/dashboard`, `GET/PUT /donor/profile`, `PATCH /donor/availability`, `GET /donor/requests?scope=pending\|active\|history\|feed`, `POST /donor/requests/:requestId/respond`, `PATCH /donor/matches/:matchId/consent`, `GET /donor/donations` |
| Recipient | `GET /recipient/dashboard`, `GET /recipient/donors`, `POST /recipient/donors/:donorId/invite`, `GET/POST /recipient/requests`, `GET/PATCH /recipient/requests/:id`, `POST …/cancel`, `POST …/fulfill`, `POST …/matches/:matchId/donated` |
| Admin | `GET /admin/stats`, `/admin/analytics`, `/admin/activity`; users: `GET /admin/users`, `GET/DELETE /admin/users/:id`, `PATCH …/status`; donors: `GET /admin/donors`, `POST …/:id/verify`; requests: `GET /admin/requests`, `GET/PATCH …/:id`; complaints: `GET /admin/complaints`, `PATCH …/:id` |

---

## Testing

With the server running (`npm run dev` in one terminal), run this in another:

```bash
npm run test:api
```

It runs 40 end-to-end checks against the real API and database, covering registration, verification, matching,
blood-compatibility rules, consent and privacy (for example, that a phone number never leaks before consent),
role isolation between donors, recipients and administrators, the full request lifecycle, complaints and admin
management. It works on the seeded data and creates a few throwaway accounts (`smoke.*@lifelink.test`). Run
`npm run db:reset` afterwards to get a pristine database.

---

## Running like production

```bash
npm start
```

This builds the front end and serves everything from **http://localhost:4000** (API and web app on one port).
For a real deployment:
- Set `NODE_ENV=production`. Cookies are then marked `Secure`, so serve the site over **HTTPS**
- Use a long random `JWT_SECRET`, set `CLIENT_ORIGIN` to your site's address
- Set `VITE_SHOW_DEMO_LOGINS=false` before building, and remove the demo accounts
- Put the SQLite file on persistent storage and back it up. For many concurrent users, consider moving to PostgreSQL (Prisma supports it with a provider change)

---

## Troubleshooting

**`npm run setup` says the Prisma CLI could not download something.** Setup already falls back to applying the
SQL migrations directly. To do it yourself: `cd server && npm run db:init && npm run db:seed`.
If `prisma generate` itself fails, check your internet connection, proxy or firewall and try again. Prisma needs network access the first time it runs.

**Install errors mentioning `node-gyp`, Python or a C++ compiler.** You should not need a compiler. The `better-sqlite3`
database driver ships ready-made binaries, and `server/.npmrc` tells npm not to compile anything. If you see this error,
make sure you ran the install through `npm run setup` (or `npm install` inside `server/`, so that `.npmrc` is picked up)
and that your Node version is 22.12 or newer.

**"JWT_SECRET is missing or too short".** Run `npm run setup` (or `cd server && npm run env:init`) to create `server/.env`.

**Port already in use.** Change `PORT` in `server/.env` (and `VITE_PROXY_TARGET` for the client), or stop the other program.

**The page loads but every request fails with "Cannot reach the server".** The API is not running. Use `npm run dev`
(which starts both) or start `npm run dev:server` in another terminal.

**"Too many requests".** The rate limiter counts per IP. Wait a few minutes or raise `AUTH_RATE_LIMIT_MAX` in `.env` for local testing, then restart the server.

**Start over with fresh data.** `npm run db:reset`.

**Node version errors.** Install Node 22.12 or newer (the current LTS) from https://nodejs.org.

---

## Known limitations

- Notifications are in-app only. Email and SMS are not connected.
- Donor verification is a manual review by an administrator. No identity documents are collected or checked.
- Locations use a built-in list of Indian cities and optional browser geolocation. Distances are straight-line estimates.
- Rate limits are kept in memory, so they reset on restart and are per server instance.
- Eligibility rules are general guidance. A blood bank's own screening always has the final say.
