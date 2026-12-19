# Architecture

How the code is put together and why. The one-line rules are in the root `CLAUDE.md`; the topic files explain them. Terms in **bold** are defined in [CONTEXT.md](CONTEXT.md).

Read this index first, then only the topic file you need. Every architecture rule lives in one file under `architecture/`.

- [Layers and folders](architecture/layers-and-folders.md): The layers, Folder map, Testing.
- [Database access and triggers](architecture/database-access.md): Access (RLS helpers), Guard triggers.
- [Database tables](architecture/database-tables.md): Saved payslips, Contribution tables, Pay basis, Maintenance, Migrations.
- [Reads and loading](architecture/reads-and-loading.md): Pages load inside Suspense, Reads past 1,000 rows, Each read once per request, the CSV import, Fill in present days, Tables skip unchanged rows.
- [Coding conventions](architecture/conventions.md): Server Actions, Entry points, Security headers, Sign-in cookies and Server Actions, CSV exports, Money, Dates, Labels, Archive and delete, New tables and migrations, Open rules.
