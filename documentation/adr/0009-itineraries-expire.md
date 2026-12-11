# Itineraries expire: archived after 7 days, deleted 30 days later

Status: Accepted · 2026-12-09

An itinerary is a day's errand sheet. It feeds no payroll, report or BIR record, and the printed sheet is the copy the driver carries. Every night the database archives an itinerary whose date is more than 7 days past, and deletes one archived more than 30 days ago, with its people and stops (ITIN-12). This is an exception to [ADR 0003](0003-delete-only-unused.md).

A daily `pg_cron` job in Supabase runs `itinerary_expire()` at 00:05 Manila. It needs no server and no Vercel Pro plan, and it runs the same locally and in the cloud.

## Considered Options

- **Keep every itinerary (ADR 0003)**: the list and the archive grow with old errands nobody opens. Rejected.
- **A Vercel cron route**: needs Vercel Pro and a secret to call the database. Rejected.

## Consequences

- A deleted itinerary can't be recovered, PDF and preparer included. Download a PDF before it goes if it is needed.
- Delete stays revoked for admins. Only `itinerary_expire()` may remove a past itinerary's people and stops; the date lock (ITIN-6) still refuses everyone else.
- Restoring clears `archived_at`, so an itinerary more than 7 days past is archived again that night and gets a fresh 30 days.
