-- Itinerary becomes a module after Maintenance (ACC-5, ITIN-1). A new enum value
-- can't be used in the transaction that adds it, so it gets its own migration.
alter type public.app_module add value if not exists 'itinerary' after 'maintenance';
