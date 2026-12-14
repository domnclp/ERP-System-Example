# Setup

From a fresh laptop to the system running locally on fake data. Everything to do with the cloud project, Vercel and the first real payroll is in [GO-LIVE.md](GO-LIVE.md).

## 1. Install the tools

- **Node.js** (the current LTS) and **Git**.
- **Docker Desktop** for Windows: https://www.docker.com/products/docker-desktop/. Local Supabase runs in it, so real payroll data never needs to sit on the laptop (SYS-9). Docker Desktop is a per-user install; if a terminal can't find `docker`, add `C:\Users\<you>\AppData\Local\Programs\DockerDesktop\resources\bin` to PATH.

Then, in the project folder:

```bash
npm install
```

## 2. Start local Supabase

Start Docker Desktop and wait until it says it's running.

First make this laptop's JWT signing key. Local Auth signs sessions with it. `supabase/config.toml` points at the file, and git ignores it, so every laptop makes its own. The CLI fails if the file is missing, so start it as an empty list:

```bash
echo [] > supabase/signing_keys.json
```

```bash
npx supabase gen signing-key --append
```

Then:

```bash
npx supabase start
```

If you make a new key later, restart Supabase (`npx supabase stop`, then `start`). Everyone is signed out once and signs in again. Authenticator setups and data stay.

The first run downloads images (several minutes). When it finishes, it prints the API URL and keys. Run `npx supabase status` any time to see them again. Local Supabase Studio, a database dashboard, is at http://127.0.0.1:54323.

### Keeping Docker light

The app uses the database, Auth, the API, Studio and Storage. Maintenance uses Storage for equipment photos and receipts, and Inventory for proof-of-purchase and signed-slip photos. If your local stack was running with Storage off, run `npx supabase stop` and `npx supabase start`, then apply any pending migrations. That keeps your local data.

Docker on Windows runs inside WSL, which keeps memory until told otherwise. Cap it with a file named `.wslconfig` in your user folder (`C:\Users\<you>\.wslconfig`):

```
[wsl2]
memory=3GB
swap=2GB

[experimental]
autoMemoryReclaim=gradual
```

Quit Docker Desktop, run `wsl --shutdown` in PowerShell, and start Docker again for it to take effect. Raise `memory` if `supabase start` fails or the database is slow.

When you're not coding, `npx supabase stop` frees the memory and keeps the data (only `db:reset` wipes it). In Docker Desktop's settings, turn off **Start Docker Desktop when you sign in** and turn on **Resource Saver**.

## 3. Add the keys

Copy `.env.example` to `.env.local` and fill in the values `supabase status` printed:

| Key | Value | Browser? | Notes |
|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The API URL, usually `http://127.0.0.1:54321` | Yes | The project's public address |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The publishable key | Yes | Safe, because RLS decides what each admin can read |
| `SUPABASE_SECRET_KEY` | The secret key | **Never** | Bypasses every security rule. Server only; never commit it or paste it in chat |
| `TERMINAL_SERIALS` | The face terminal's serial number (System Info › Device Info), comma-separated for more than one | No | Only these terminals may push punches. Empty means none |
| `TERMINAL_IPS` | The office's public IP address, comma-separated for more than one | No | Punches are taken only from these addresses, since the serial is printed on the device. Empty means none. Vercel gives the address; locally there is none, so the endpoint answers 403 |
| `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET` | The Google client secret (below) | **Never** | Read by the Supabase CLI only |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | The Google Maps browser key (GO-LIVE section 8) | Yes | Optional. Picks places on itineraries and the Employer's Office place (ITIN-8). Restricted by website to `localhost:3000` and the production address, and to Maps JavaScript API and Places API (New). Empty: the place fields are hidden and the page says "Google Maps isn't set up yet." Restart `npm run dev` after adding it, and rebuild for `next start`, since the browser gets it at build time |
| `GOOGLE_MAPS_SERVER_KEY` | The Google Maps server key (GO-LIVE section 8) | **Never** | Optional. Suggest order (ITIN-9), which also needs the browser key. Restricted to Routes API. Server only. Empty: Suggest order is hidden. Restart `npm run dev` after adding it |
| `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` | The Google Map ID (GO-LIVE section 8); locally `DEMO_MAP_ID` | Yes | Optional. The route map on itineraries (ITIN-13), which also needs the browser key. Empty: no route map. Restart `npm run dev` after adding it, and rebuild for `next start` |

For Google sign-in to work locally, also create a file named `.env` (not `.env.local`) with the Google client secret. The Supabase CLI reads `env()` values only from `.env`:

```
SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_SECRET=paste-the-secret-here
```

The Google client ID is already in `supabase/config.toml`; the secret is in your password manager, and in Google Cloud under the `Example ERP` client (section 6). Git ignores every `.env*` file except `.env.example`.

## 4. Load the test data and accounts

```bash
npm run db:reset
```

This rebuilds the local database from the migrations, loads `supabase/seed.sql` (10 fake employees covering each pay case, in the departments and job designations the migrations add, and 46 fake inventory items across the nine categories), and creates three test accounts, none linked to an employee: a Super Admin (`super-admin-test@example.test`), an Admin (`admin-test@example.test`), and a Bidding Officer with no permissions (`no-access-test@example.test`), for `npm run check:data-api`.

It then runs `db:year` (below), so every reset ends with 100 fake employees, Jan 1–Nov 30 2026 payroll Locked and Dec 1–15 Open. It also adds fake inventory history from Sep 1 to Dec 3: suppliers, receipts with placeholder photos, and releases. This is the default local data. It wipes everything local, including authenticator setups, so run it only when you want a clean start.

### A full year of payroll

To test the reports (remittances, 13th month, the Certificate of Compensation (BIR 2316)) you need approved payroll. `db:reset` already runs it. To run it alone, the database must have no cutoffs (right after a reset):

```bash
npm run db:year
```

It turns the seed into 100 fake employees, no two sharing a first or last name, with every detail filled in (birthday, address, contact number, sex, civil status, all four government IDs). 75 are on the ₱645 minimum wage, 15 earn ₱650–₱950 and 10 earn ₱1,000–₱2,000; 10 are contractual or project-based; three are separated during the year. It fills Jan 1–Nov 30 2026 with varied attendance, leave, cash advances and adjustments / others, with every request decided. It approves and locks those cutoffs with the payslips the app works out (`loadCutoffPayroll`), and records every month's SSS, PhilHealth and Pag-IBIG remittance and BIR filing, paid on the 8th of the next month. Dec 1–15 stays Open, filled up to yesterday (Dec 15 at the latest) with plain present days, so no request is waiting. A working day that passes after the reset is empty and waits as an absence. It also adds fake inventory history (INV-17) and refuses to run if any cutoff or inventory movement exists. It runs under Vitest (`scripts/year-data.ts`) so it can load the app's own payroll code, and uses Docker to apply request decisions.

## 5. Run the app

```bash
npm run dev
```

Open http://localhost:3000. Sign in with Google, or, locally only, with the test-account shortcut on the sign-in page: the password is `DEV_LOGIN_PASSWORD` in `.env.local`, generated by `db:reset`. On first sign-in each account scans a QR code with an authenticator app (Google Authenticator works); it appears as "Example ERP".

Or press **F5** in VS Code to run the app with the debugger in Brave (the browser is set in `.vscode/launch.json`).

For a production-build browser check, build first. Then stop your dev server with Ctrl+C in its terminal so the production server can use port 3000. When you finish, stop the production server and run `npm run dev` again.

```bash
npx next build
```

```bash
npx next start -p 3000
```

### Checking speed at real size

The seed has 10 employees, too few to show slow pages. To add 120 more fake employees and a full cutoff of their attendance to your current data (no reset, and running it twice adds nothing):

```bash
npm run db:scale
```

It needs an open cutoff that covers today. Then, with the build running on 3000, time the seven speed-check clicks (archive and restore an employee, add a rate, save a day, Fill in present days, send for review, approve, add a holiday) and see how much JavaScript each signed-in page ships:

```bash
npm run time:clicks -- http://localhost:3000
```

To use a separate open cutoff, pass its ID to both commands. Run `npm run db:scale -- <cutoff-id>` and then `npm run time:clicks -- http://localhost:3000 <cutoff-id>`.

It opens Edge with its own profile in `.speed-profile/` (git-ignored). The first time, sign in there yourself as the Super Admin. Each click runs three times on the fake rows, which are put back afterwards. It fails if a click's median is over 150 ms.

### Checking Payroll's Menu

With the build running on 3000 and a current cutoff, check Payroll's Menu, the totals charts and the register's payslip peek (the checks are listed at the top of `scripts/check-payroll-menu.mjs`):

```bash
npm run check:payroll-menu -- http://localhost:3000 before
```

It uses the same signed-in Edge profile and only reads. It screenshots the totals cards, the peek and the Menu's pages, light and dark, into `.scratch/payroll-menu/screenshots/<name>/` (git-ignored); the last argument is the folder name. It fails if any check fails.

The other commands (tests, type checks, regenerating database types) are listed in the root `CLAUDE.md`.

### Freeing disk space

The `.next/` folder grows with use (over 3 GB by November 2026) and rebuilds itself. To clear it, stop the dev server, delete `.next/`, and start it again. The first page loads are slower while the cache fills. `.speed-profile/` is also safe to delete, but you'll have to sign in to its Edge window again.

## 6. The Google sign-in client

Already set up on 2026-10-24; this is for reference, or if it ever has to be recreated. It lives in Google Cloud project `Example ERP`, owned by the everyday Super Admin's Google account. Ownership moves to the owner account in security week ([SECURITY.md](SECURITY.md)).

1. https://console.cloud.google.com → the project → **Google Auth Platform**.
2. **Branding**: app name `Example ERP`, support and developer email your Gmail. **Audience**: External (admins use ordinary Gmail). **Data Access**: only `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`, which need no Google review.
3. **Clients** → the `Example ERP` web client:
   - Authorized JavaScript origins: `http://localhost:3000` and `https://your-app.vercel.app`
   - Authorized redirect URIs: `http://127.0.0.1:54321/auth/v1/callback` (local) and `https://<project-ref>.supabase.co/auth/v1/callback` (cloud)
4. The client ID goes in `supabase/config.toml`, and the secret in `.env` (section 3). The client ID isn't secret; the secret is. If the secret is lost, create a new one under the same client and replace it in `.env` and in the cloud project.
