# Go-live checklist

Everything between today's local system and the first real payroll, in order. Payroll's first pass is built and tested locally ([REQUIREMENTS.md](REQUIREMENTS.md)). What's left needs your accounts, your passwords, or a business decision. Steps 2 and 3 are mostly done (2026-11-12); each step says what's left.

## 1. Settle the open questions that change the numbers

Each is a setting or a small change once answered. The details are in [open-questions.md](requirements/open-questions.md).

- **PAY-15** Match the system to a past Excel payroll (names removed), line by line, to the centavo.
- **ATT-7** The real working hours, grace period and rest days (Payroll › Work schedule).
- **PAY-4** Check the SSS, PhilHealth and Pag-IBIG contribution tables against the official circulars (Payroll › Deductions).
- **PAY-14** Have the accountant confirm the minimum wage earner exemption (RA 9504, RR 8-2018), and that their taxable extras are withheld each cutoff by the semi-monthly table (2026-11-21), and **PAY-13** the late rate on premium days.
- **PAY-24** Enter the real minimum wage for the region under Payroll › Deductions (the local data has a draft ₱645).
- **PAY-14** ~~Remove the Withhold BIR tax switch so tax is always withheld~~ Done 2026-11-12. The seeded table matches RR 11-2018 (checked 2026-11-11).
- **PAY-8** What counts as basic pay for the 13th month.
- **PAY-22, PAY-10** Employer shares and agency upload formats; the bank's payout file format.
- **REC-2** The real department names (Employees › Departments).
- **SYS-10** Which admins do what day to day, so their roles fit (Admins › Roles).

## 2. Set up the cloud database

The cloud project `example-erp` (ref `<project-ref>`, Singapore) exists and the CLI is linked to it (2026-10-23). Its organization is owned by the owner account since 2026-12-14 ([SECURITY.md](SECURITY.md)). Public sign-up is off and the authenticator (TOTP) is on there. As of 2026-11-12 all migrations are pushed, Google sign-in is on and sessions use an ES256 key, so 2.2, 2.4 and 2.5 are done. Still to check: the Pro plan (2.1).

1. Upgrade the Supabase organization to **Pro** ($25 a month) before any real data goes in: free projects pause when idle and get no daily backups.
2. Push the migrations. You'll be asked for the database password from your password manager. Keep `--remote`: since Supabase CLI 3, a plain `db push` goes to the local database.

   ```bash
   npx supabase db push --remote
   ```

   This creates the tables, access rules, the 2026 holidays, the default work schedule and contribution tables, and the Super Admin and Admin roles. None of the fake test data goes up.
3. Check how the cloud's auth settings differ before changing any:

   ```bash
   npx supabase config diff
   ```

   Never run a plain `npx supabase config push`: `config.toml` holds local-only values (a `localhost` redirect, email confirmations off) that mustn't reach the cloud. Change only the settings you mean to.
4. Turn Google on: Supabase dashboard → **Authentication → Sign In / Providers → Google**, paste the client ID and secret ([SETUP.md](SETUP.md#6-the-google-sign-in-client)), save.
5. Switch the project to asymmetric JWT signing keys: Supabase dashboard → **Project Settings → JWT Keys**, move from the legacy shared secret to an ECC (P-256) signing key. Without it, the proxy's `getClaims()` asks the Auth server on every request, which adds a round trip to every page and click. The local project already uses one ([SETUP.md](SETUP.md#2-start-local-supabase)). Switching signs everyone out once.

## 3. Deploy on Vercel

Deployed 2026-11-12 at `https://your-app.vercel.app`; every push to `main` deploys it. Keep one Vercel project for the repo: importing it again makes a second project that builds every push on its own. A change with a migration needs `npx supabase db push --remote` first.

1. Sign in to https://vercel.com with GitHub (`domnclp`). **Add New → Project**, import `domnclp/payroll-operations-system`, and keep the Next.js defaults. `vercel.json` already pins the server to Singapore.
2. Add the environment variables from Supabase → Project Settings → API Keys:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY`, marked **Sensitive**. The server needs it to add accounts, reset authenticators and show sign-in status.

   Set them for Production only. Preview deploys of other branches would otherwise run against the real database.
3. Deploy, then point everything at the production address above. Don't use the address shown on a single deployment (`…-<code>.vercel.app`): it changes every deploy and sits behind Vercel's login.
   - Supabase → **Authentication → URL Configuration**: set the **Site URL** to it and add `https://<your-address>/**` to the redirect URLs. Without `https://` and `/**`, sign-in breaks.
   - Google Cloud → the `Example ERP` client: add it under **Authorized JavaScript origins**.
4. Upgrade to **Vercel Pro** ($20 a month) when cron jobs or team access are needed.

## 4. Create the first admin and check sign-in

1. Make a file named `.env.cloud` (git ignores it) with the cloud project's values:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_SECRET_KEY=paste-the-secret-key-here
   ```

2. Create your Super Admin (done 2026-11-12). The script refuses to run if one already exists:

   ```bash
   node --env-file=.env.cloud scripts/bootstrap-super-admin.mjs <your email> "<your name>"
   ```

3. Sign in on the Vercel address with Google and set up your authenticator. This is also the first real check that Google sign-in works for a pre-created account while public sign-up is off (ACC-2, [adr/0005](adr/0005-google-sign-in-plus-authenticator-code.md)).
4. Add the Recovery Super Admin (ACC-9), so a lost phone never locks everyone out: invite the owner account from Users with the Super Admin role, sign in with it once and set up its authenticator. Until then, if you lose your own authenticator, clear it from the laptop and set up a new one at the next sign-in:

   ```bash
   node --env-file=.env.cloud scripts/reset-authenticator.mjs <your email>
   ```
5. Decide on Cloudflare Access or Vercel Firewall in front of the site (ACC-14), and a maximum session length (ACC-12).
6. Check speed from the office: every click should finish within 300 ms (speed spec). The timing script refuses non-local databases, so time a few clicks by hand in the browser's network panel instead: save an attendance day, archive and restore an employee, send a cutoff for review.

## 5. Enter the real data

1. Departments.
2. Employees: job designation, department, employment type, hire date, government ID numbers, and each one's daily rate with the date it starts.
3. Annual leave allowances where someone carries days over.
4. The work schedule, contribution percents and payslip settings from step 1.
5. Holidays: check the 2026 list against any new proclamation, and add Eid'l Fitr and Eid'l Adha when proclaimed.
6. Admin accounts for the people who'll run payroll, with roles that match SYS-10. The starter Admin role can enter and correct payroll but can't approve, lock or export it.
7. The Employer (the Employer screen in the sidebar, PAY-25): the registered name, business name, TIN with branch code, address, ZIP and RDO code, then pick **Approved by** (the Proprietress) and **Prepared by**. Until both are picked, every payslip PDF prints those signature lines blank.
8. Inventory (INV-16): give the Inventory Manager role View, Create, Edit and Export, and the Procurement Head role View, Edit, Approve and Export. Check that the Inventory Manager has Google sign-in and an authenticator code, and that the Materials stockroom has a computer.
9. Inventory opening balances (INV-12): before the first real receipt or release, count both stockrooms in full on **Inventory › Count**. Each item's first count becomes its opening balance with no approval. An item received before its first count has no opening count: a difference over 2% waits for approval. Then, before the first receipt of each item, type its **Opening unit cost** from the last invoice on its item page. An item marked **No unit cost** still needs one.

## 6. Run alongside Excel

1. Create cutoffs by hand (period start, period end, pay day), and run one or two in both the system and Excel.
2. Compare every payslip: gross, each deduction, net. Note any difference and why.
3. Only after a cutoff matches: approve, lock, and download the payslips and payout list from the system.
4. Then switch over, and keep the last Excel files as the record of the old way.

## 7. Connect the face terminal

The ZKTeco SpeedFace-V3L Lite at the door (ATT-2, ATT-11), serial `<terminal-serial>`, firmware ZMM510-NF24VC-Ver1.2.11. The push endpoint is built and tested against the laptop on WiFi (2026-11-21). These steps move it to the LAN cable and the website.

### Before you start

1. The punch rule is the four punch windows (ATT-11). The terminal can't lock itself to times in T&A PUSH mode, so it stays on all day and the server ignores punches outside the windows.
2. The cloud has the 2026-11-21 migrations: employee numbers (`AEP-<year>-<n>`, which renumbers saved employees) and terminal punches. Check with `npx supabase db push --remote --dry-run`, then `npx supabase db push --remote`.
3. Real employees are entered on the website (step 5), so their numbers are final.

### The website

4. Find the office's public IP address: on the office network, open https://api.ipify.org. If the internet provider changes it from time to time, ask them for a static IP, or update the setting when punches stop arriving.
5. Vercel → the project → **Settings → Environment Variables**: add `TERMINAL_SERIALS` = `<terminal-serial>` and `TERMINAL_IPS` = the address from step 4, for Production. Push `main` (or redeploy) so they take effect.
6. Check from the laptop on the office network: `curl -i "https://your-app.vercel.app/iclock/cdata?SN=<terminal-serial>"` returns 200 with `GET OPTION FROM`. Any other serial, or the same call from another network such as a phone's data, returns 403.
7. If Cloudflare Access or Vercel Firewall goes in front of the site (ACC-14), let `/iclock/` through without sign-in, or the terminal is blocked.

### The cable

8. Run a LAN cable from the router or a switch to the terminal. Find the router's address range in its admin page (for example 192.168.68.x) and pick a free address outside its DHCP range, or reserve one for the terminal's MAC address (System Info › Device Info).
9. Terminal: **COMM. › Ethernet**: IP address (the one from step 8), subnet mask `255.255.255.0`, gateway (the router's address), DNS `8.8.8.8`.
10. **COMM. › Network Diagnosis**: test `8.8.8.8`. When it passes, turn WiFi off in **COMM. › Wi-Fi Settings**, so the terminal uses only the cable.
11. **System › Date Time**: Auto Sync on with `time.google.com`, time zone UTC+08:00. Check the clock against a phone.

### Point the terminal at the website

12. **System › Device Type Settings**: **T&A PUSH**. In A&C PUSH it sends `DeviceType=acc` and loops on `/iclock/registry`, which the endpoint doesn't support.
13. **COMM. › Cloud Server Setting**: Enable Domain Name on, server address `https://your-app.vercel.app`, port `443`, HTTPS on, proxy off. A cloud icon on the standby screen means it connected.
14. Punch once yourself inside a window. In Vercel → **Logs**, look for `POST /iclock/cdata ... table=ATTLOG` with status 200. A 403 means the serial or the office IP doesn't match the settings in step 5. Then open Attendance › the open cutoff › your sheet and check the day.
15. If it doesn't connect: Vercel only serves HTTPS, and plain HTTP is redirected, which the terminal won't follow. Check that HTTPS is on and the address starts with `https://`. If the terminal can't make the HTTPS connection at all, check for a firmware update with the supplier before anything else.

### Staff

16. Add each employee on the terminal (**User Mgt. › New User**) with the User ID = the digits of their number on the website (AEP-2019-001 is `2019001`). Register their face. A User ID can't be changed later.
17. Have each one punch once, and check their sheet. A punch with an unknown User ID is kept in `terminal_punches` with "No employee has this terminal ID." Check them on Attendance › **Unused punches**.
18. The terminal never changes a day it didn't start, or a time typed by hand. For days the terminal should fill, leave them as No entry yet. Fill in present days doesn't show on the website.

## 8. Google Maps for Itinerary

Itinerary works without Google; places, Suggest order and the route map need it (ITIN-8, ITIN-9, ITIN-11, ITIN-13). Google's global price list, read 2026-12-09: Dynamic Maps $7 per 1,000 map loads (10,000 free a month), Place Details Pro $17 per 1,000 (5,000 free), Compute Routes Essentials $5 per 1,000 (10,000 free). Check them again before turning billing on.

1. In Google Cloud, create a project for the Maps keys (it can be the project that holds the `Example ERP` sign-in client).
2. Link a billing account. Google asks for one even when use stays within the free monthly limits (unverified).
3. Enable **Maps JavaScript API**, **Places API (New)** and **Routes API**. Nothing else.
4. Create two API keys:
   - **Browser key**: application restriction "Websites" with `http://localhost:3000/*` and `https://your-app.vercel.app/*`; API restriction to Maps JavaScript API and Places API (New). In Vercel it is `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`, for Production only.
   - **Server key**: API restriction to Routes API only. Vercel has no fixed outgoing address, so it can't be restricted by IP; it relies on staying secret. In Vercel it is `GOOGLE_MAPS_SERVER_KEY`, marked **Sensitive**, for Production only.
5. Set a budget with an email alert on the billing account (for example ₱500 a month), so a leaked key or a bug shows up early.
6. Set daily quotas in **APIs & Services → each API → Quotas**: about 500 Places Autocomplete requests, 200 Place Details requests and 50 Compute Routes requests a day cover the expected use (5 itineraries a day with 8 stops) several times over.
7. Redeploy (the browser key is read at build time), then the Super Admin sets the **Office place** on the Employer page.
8. Make one real itinerary in Metro Manila and check the places, the "Open in Google Maps" links, Suggest order and the route map before relying on them.
9. Route map (ITIN-13): in **Google Maps Platform → Map management**, create a Map ID for JavaScript, Vector. In Vercel it is `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID`, for Production only; redeploy. Each itinerary page that opens loads a map (the Dynamic Maps SKU). After the first month, check the usage on **Google Maps Platform → Metrics** against the free 10,000 loads.

The nightly clean-up of old itineraries (ITIN-12) needs no Google. Its migration turns on `pg_cron`. After the push, check that **Integrations → Cron** in Supabase lists the `itinerary-expire` job.

## Afterwards

- Idle sign-out after an hour (ACC-11), available on Supabase Pro.
- What the audit log records and who sees it (REC-4).
- Stricter protection for government ID numbers and rates (REC-3).
