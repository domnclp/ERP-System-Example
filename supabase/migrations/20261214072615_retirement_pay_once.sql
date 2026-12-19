-- PAY-26: an employee gets retirement pay once. A second live one is refused, so
-- two tabs can't both add it; archiving it lets the calculator add it again.
create unique index adjustments_one_retirement_pay on public.adjustments (employee_id)
  where kind = 'retirement_pay' and archived_at is null;
