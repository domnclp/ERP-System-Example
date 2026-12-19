-- 2027 national holidays (PAY-16), Proclamation No. 1427 (September 8, 2026). Not test
-- data: the real calendar. Eid'l Fitr, Eid'l Adha and local special days are
-- proclaimed separately; add them when announced. A date already added by hand
-- is kept.

insert into public.holidays (holiday_date, name, kind) values
  ('2027-01-01', 'New Year''s Day', 'regular'),
  ('2027-02-06', 'Chinese New Year', 'special_non_working'),
  ('2027-02-25', 'EDSA People Power Revolution Anniversary', 'special_working'),
  ('2027-03-25', 'Maundy Thursday', 'regular'),
  ('2027-03-26', 'Good Friday', 'regular'),
  ('2027-03-27', 'Black Saturday', 'special_non_working'),
  ('2027-04-09', 'Araw ng Kagitingan', 'regular'),
  ('2027-05-01', 'Labor Day', 'regular'),
  ('2027-06-12', 'Independence Day', 'regular'),
  ('2027-08-21', 'Ninoy Aquino Day', 'special_non_working'),
  ('2027-08-30', 'National Heroes Day', 'regular'),
  ('2027-11-01', 'All Saints'' Day', 'special_non_working'),
  ('2027-11-02', 'All Souls'' Day', 'special_non_working'),
  ('2027-11-30', 'Bonifacio Day', 'regular'),
  ('2027-12-08', 'Feast of the Immaculate Conception', 'special_non_working'),
  ('2027-12-24', 'Christmas Eve', 'special_non_working'),
  ('2027-12-25', 'Christmas Day', 'regular'),
  ('2027-12-30', 'Rizal Day', 'regular'),
  ('2027-12-31', 'Last Day of the Year', 'special_non_working')
on conflict (holiday_date) where archived_at is null do nothing;
