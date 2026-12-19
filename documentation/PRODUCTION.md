# Production

How the live system is set up, released and rolled back. What's left before the first real payroll is in [FIRST-PAYROLL.md](FIRST-PAYROLL.md). Who owns each account and where each secret lives is in [SECURITY.md](SECURITY.md).

- **Address:** `https://app.example.com` (since 2026-12-19). `https://your-app.vercel.app` redirects to it.
- **App:** Vercel, server pinned to Singapore by `vercel.json`. Only `main` deploys.
- **Database and sign-in:** Supabase project `example-erp` (ref `<project-ref>`, Singapore), on Pro.

## Release a change

Every push to `main` builds. Production moves to it once CI passes.

1. Run the checks in `CLAUDE.md`.
2. When the change has a migration, push the migration first. It must work with the app that is live now.

   ```bash
   npx supabase db push --remote --dry-run
   npx supabase db push --remote
   ```

   Keep `--remote`: since Supabase CLI 3, a plain `db push` goes to the local database. Fake test data never goes up.
3. When the change needs a new environment variable, add it in Vercel before the push.
4. Push `main`. If CI fails after a migration went up, fix forward with a new push.
5. When the deploy is live, check the part that changed on the production address.

## Roll back

Vercel → **Deployments → Instant Rollback**. The database stays as it is, so the older app must work with the newer migrations.

**Rolling back to an app from before 2026-12-19** (commit `33b233a`) also needs this in the Supabase SQL editor, or authenticator codes stop working (ACC-2, [ADR 0013](adr/0013-passwords-and-codes-are-checked-through-the-server.md)):

```sql
select setval('public.code_checks_through_server', 1, false);
```

The first code checked by the newer app switches the check back on.

## Vercel

Keep one Vercel project for the repo: importing it again makes a second project that builds every push on its own.

**Environment variables.** Set them for Production only. Preview deploys of other branches would otherwise run against the real database. A change takes effect at the next deploy.

| Name | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | From Supabase → Project Settings → API Keys |
| `SUPABASE_SECRET_KEY` | **Sensitive.** The server needs it to add accounts, reset second steps, check passwords and codes, and show sign-in status |
| `PASSWORD_SECRET` | **Sensitive.** The server mixes it into every password (ACC-2). Make one for production with the command below; never reuse the one in `.env.local`. Keep a copy where the other secrets are kept. Changing it ends every password, and admins then sign in with Google and set a new one |
| `TERMINAL_SERIALS`, `TERMINAL_IPS` | The face terminal's serial and the office's public IP address ([Face terminal](#face-terminal)) |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, `GOOGLE_MAPS_SERVER_KEY`, `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` | [Google Maps](#google-maps) |

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

**Deployment Checks** hold production until CI passes: **Settings → Build and Deployment → Deployment Checks → Add Checks → GitHub**, the **Checks** job of the `CI` workflow. It shows only with **Show All Checks** on. Proved 2026-12-19: a commit that failed a test stayed off production. **Force Promote** skips the check; use it only in an emergency ([SECURITY.md](SECURITY.md#deploys)).

**Domain.** Vercel → the project → **Settings → Domains**, with a CNAME record named `app` at Cloudflare. Keep its proxy status on **DNS only**: Cloudflare's proxy can hide visitors' IP addresses, which the firewall and the terminal check need. Don't use the address shown on a single deployment (`…-<code>.vercel.app`): it changes every deploy and sits behind Vercel's login.

**Firewall** (ACC-14). Vercel → the project → **Firewall → Rules**, in this order. Leave **Bot Protection** off: it would challenge the terminal. [FIRST-PAYROLL.md](FIRST-PAYROLL.md) says which rules are still to add.

1. **Bypass:** the path starts with `/iclock/` and the IP address is the office's (`TERMINAL_IPS`). Bypass skips the rules after it.
2. **Challenge:** the country is not the Philippines.
3. **Rate limit:** the path is `/login` or `/two-factor`, or starts with `/auth/`. 30 requests per 60 seconds, by IP address, then deny (429).
4. On Vercel Pro only (the free plan allows 3 rules): **Deny:** the path starts with `/iclock/`. Only the office passed rule 1.

## Supabase

**Auth settings.** `config.toml` holds local-only values (a `localhost` redirect, email confirmations off) that mustn't reach the cloud. Never run a plain `npx supabase config push`. See what differs first, then change only the settings you mean to:

```bash
npx supabase config diff
```

| Setting | Value in the cloud |
|---|---|
| Public sign-up | Off (ADR 0004) |
| Google provider | On, with the client ID and secret from [SETUP.md](SETUP.md#6-the-google-sign-in-client) |
| Site URL and redirect URLs | `https://app.example.com`, and the same with `/**`. Without `https://` and `/**`, sign-in breaks |
| JWT signing key | ES256 (P-256). With the old shared secret, the proxy would ask the Auth server on every request. Switching keys signs everyone out once |
| Access token, idle sign-out, longest sign-in | 900 seconds, 1 hour (ACC-11), 9 hours (ACC-12) |
| Prevent use of leaked passwords | Off. Supabase sees only the mixed password, and the system checks leaks itself (ACC-2) |

The address is also listed in Google Cloud → the `Example ERP` client → **Authorized JavaScript origins**.

**Nightly clean-up of old itineraries** (ITIN-12). **Integrations → Cron** lists the `itinerary-expire` job.

## When a Super Admin is locked out

Another Super Admin resets the second step in the app (ACC-9). If no Super Admin can sign in, do it from the laptop.

1. Make a file named `.env.cloud` (git ignores it), and delete it afterwards:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SECRET_KEY=paste-the-secret-key-here
   ```

2. Run:

   ```bash
   node --env-file=.env.cloud scripts/reset-authenticator.mjs <your email>
   ```

3. Sign in with Google and set up a new second step. The script also clears the password and signs the account out everywhere, as the app's reset does.

## Face terminal

The ZKTeco SpeedFace-V3L Lite at the door (ATT-2, ATT-11), serial `<terminal-serial>`, firmware ZMM510-NF24VC-Ver1.2.11. Connecting it is in [FIRST-PAYROLL.md](FIRST-PAYROLL.md#7-connect-the-face-terminal).

- **The office's IP address changed:** punches stop. Update `TERMINAL_IPS` in Vercel, redeploy, and update firewall rule 1. https://api.ipify.org shows the address.
- **Punch windows:** the terminal can't lock itself to times, so it stays on all day and the server ignores punches outside the four windows (ATT-11).
- **A new employee:** add them on the terminal with the User ID = the digits of their employee number (AEP-2019-001 is `2019001`). A User ID can't be changed later.
- **An unknown User ID:** the punch is kept and shows on Attendance › **Unused punches**.
- **Days it leaves alone:** it never changes a day it didn't start, or a time typed by hand. For days it should fill, leave them as No entry yet.
- **The terminal is down:** staff stamp a Comix card, and the attendance clerk types the times by hand. Keep the clock and blank cards by the door.
- **An employee's last day:** the attendance clerk deletes their user, and with it their face template, from the terminal (REC-9).

## Google Maps

Itinerary works without Google; places, Suggest order and the route map need it (ITIN-8, ITIN-9, ITIN-11, ITIN-13).

- **APIs on:** Maps JavaScript API, Places API (New) and Routes API. Nothing else.
- **Browser key** (`NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`): websites `http://localhost:3000/*` and `https://app.example.com/*`; Maps JavaScript API and Places API (New) only.
- **Server key** (`GOOGLE_MAPS_SERVER_KEY`, **Sensitive**): Routes API only. Vercel has no fixed outgoing address, so it can't be restricted by IP; it relies on staying secret.
- **Map ID** (`NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`): **Google Maps Platform → Map management**, JavaScript, Vector.
- **Daily quotas:** [below](#google-maps-daily-quotas).
- **Budget:** an email alert on the billing account (for example ₱500 a month), so a leaked key or a bug shows up early.

The browser key and the Map ID are read at build time, so redeploy after changing one.

### Google Maps daily quotas

**Google Maps Platform → Quotas** → pick the API → tick the quota → **Edit** → **Submit request**. The wording in the console may differ a little; change the "per day" rows and leave the "per minute" rows alone.

| API | Quota | Per day | A busy day uses about |
|---|---|---|---|
| Maps JavaScript API | Map loads per day | 300 | 25 |
| Places API (New) | AutocompletePlacesRequest per day | 1,000 | 500 to 750 |
| Places API (New) | GetPlaceRequest per day (Place Details) | 400 | 235 |
| Routes API | Directions - ComputeRoutes per request quota per day | 300 | 125 |

A busy day is 5 new itineraries with 8 stops. For each one the admin changes 2 places, moves stops 5 times, uses Suggest order twice, and opens it 4 more times with a fresh page load. The system asks Google for:

- **Map loads:** one each time an itinerary page opens, and one when the theme changes.
- **Autocomplete:** one every few letters typed in a place field, about 10 to 15 for each place.
- **Place Details:** one for each place picked, and one for each different place when the page loads (9 for 8 stops and the Office place). Going between pages without a reload asks for nothing again.
- **Compute Routes:** one for the driving line when an itinerary opens, one after each change to its places or their order, and one for each Suggest order.

At a limit, that part of Itinerary stops working until the quota resets at midnight Pacific time (4 PM in Manila, 3 PM during US daylight time). The Autocomplete limit matters most: without it no place can be picked, and every stop needs a place (ITIN-8), so a new itinerary can't be saved.

**Prices,** read 2026-12-19 from [Google's price list](https://developers.google.com/maps/billing-and-pricing/pricing). "Most it could cost" is the limit used up every day of a 31-day month, all at that price.

| What the system does | Billed as | Per 1,000 | Free a month | Most it could cost |
|---|---|---|---|---|
| Opens a map | Dynamic Maps | $7 | 10,000 | $0 |
| Searches, then picks a place | Autocomplete Session Usage | $0 | Unlimited | $0 |
| Searches, then gives up | Autocomplete Requests | $2.83 | 10,000 | $59 |
| Looks up a picked place | Place Details Enterprise + Atmosphere | $25 | 1,000 | $285 |
| Looks up a saved place | Place Details Pro | $17 | 5,000 | $126 |
| Draws the driving line | Compute Routes Essentials | $5 | 10,000 | $0 |
| Suggest order | Compute Routes Pro | $10 | 5,000 | $43 |

Picking a place [ends a search session](https://developers.google.com/maps/documentation/places/web-service/session-pricing), which Google bills at its top Place Details price. [Suggest order](https://developers.google.com/maps/documentation/routes/opt-way) bills as Pro because Google reorders the stops.

Only Place Details could pass the free amounts in normal use. A busy day on 22 working days costs about $3 a month, and on all 31 days about $26. To stay free whatever happens, the limits would have to be 32 Place Details, 322 Autocomplete and 161 Compute Routes a day, and 32 Place Details is too few for one busy day.

## A new cloud project

Only for a rebuild or the restore drill. The first one was set up between 2026-10-23 and 2026-12-19.

1. Link the CLI to the project and push the migrations (`npx supabase db push --remote`). They create the tables, access rules, the 2026 and 2027 holidays, the default settings, and the Super Admin and Admin roles.
2. Apply the [Supabase settings](#supabase) above.
3. In the SQL editor, check that the database can add its trigger to Auth's table. This must return `true`:

   ```sql
   select has_table_privilege('postgres', 'auth.mfa_challenges', 'trigger, update');
   ```

4. Set the environment variables where the app runs.
5. With the new project's values in `.env.cloud`, create the first Super Admin. The script refuses to run if one already exists:

   ```bash
   node --env-file=.env.cloud scripts/bootstrap-super-admin.mjs <your email> "<your name>"
   ```

6. Sign in with Google and set up the second step.
