-- Pag-IBIG's due day becomes the 7th (PAY-21, Circular 499 from August 21,
-- 2026). The month is due by the first letter of the employer's registered
-- name; this company's starts with A, so its window is the 1st to the 7th.
-- Only a rule still on the starting 15th moves, so one the Super Admin
-- already changed stays.
update public.due_date_rules set day = 7 where agency = 'pagibig' and day = 15;
