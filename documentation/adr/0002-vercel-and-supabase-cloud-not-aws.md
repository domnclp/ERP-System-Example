# App hosting and team documents

Status: Accepted · 2026-10-23

A solo developer needs managed hosting within the US$100 monthly hosting budget. Next.js runs on Vercel Pro. The database, authentication, and app file storage run on Supabase Pro. Both use Singapore for proximity to the Philippines.

On 2026-11-14, the company chose Google Workspace Business Starter for 20 Example ERP admins. Staff use Google Shared Drives for team documents. Example ERP manages employee, attendance, and payroll records. Supabase Storage holds files the app needs to serve or protect through app permissions.

| Subscription | Monthly budget |
| --- | ---: |
| Vercel Pro | US$20 |
| Supabase Pro | US$25 |
| App hosting subtotal | US$45 |
| Google Workspace Business Starter, 20 seats at US$7 per seat | US$140 |
| Total before taxes and usage charges | US$185 |

## Considered Options

- **AWS** (Amplify or Lambda, RDS, Cognito, S3): the same infrastructure underneath, but each service is assembled and secured by hand, bills are easy to exceed, and new Next.js features arrive later. Rejected for now. Moving is realistic later because Supabase is standard Postgres.
- **A rented server or office server**: cheapest, but backups, patches and outages become the developer's job. Rejected.
- **Railway**: a strong second choice if the system ever needs always-running processes.
