# Payroll and operations system

An internal web system I built alone for a government procurement services company in the Philippines. It replaces manual Excel work: payroll, attendance, inventory, itineraries and maintenance.

This is a portfolio copy. The company name (shown as "Acme Enterprises"), people, addresses and cloud identifiers are placeholders, and all data is fake.

Built with Next.js 16, React 19, TypeScript, Tailwind v4 and Supabase (Postgres with Row Level Security). Admins sign in with Google, then an authenticator code. Accounts are invite-only.

## Run it locally

Needs Node.js and Docker Desktop. The full first-time steps, including keys and Google sign-in, are in [documentation/SETUP.md](documentation/SETUP.md).

```bash
npm install
```

```bash
npx supabase start
```

```bash
npm run dev
```

Then open http://localhost:3000. Local development uses fake data only.

## Documentation

Start at [documentation/README.md](documentation/README.md): what the system must do, the glossary, the decisions behind it, the architecture, the design system, and the go-live checklist.
