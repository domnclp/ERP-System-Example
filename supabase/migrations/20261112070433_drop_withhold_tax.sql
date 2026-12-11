-- Go-live (PAY-14): BIR tax is always withheld, so the Withhold BIR tax switch goes.
alter table public.payroll_settings drop column withhold_tax;
