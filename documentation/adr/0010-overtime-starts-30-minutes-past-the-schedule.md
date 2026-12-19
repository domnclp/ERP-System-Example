# Overtime starts 30 minutes past the schedule

Status: Accepted · 2026-12-15

Overtime counts only when the morning time in is more than 30 minutes before the scheduled start, or the afternoon time out is 30 minutes or more after the scheduled end (PAY-11). A Present day that ends 17:29 against a 17:00 end has no overtime. A day on a flexible schedule has no buffer: every minute past 8 hours counts.

Real overtime at the company runs for hours, never for a few minutes. The buffer keeps the terminal's queue at time out, a late bus or a short chat from turning into overtime requests that someone must decide every day.

## Considered Options

- **Count every minute past the schedule**: matches the Labor Code to the letter (Art. 87: work beyond 8 hours is overtime). Every time out a few minutes late becomes a request to approve or reject. Rejected.

## Consequences

- Work of up to 29 minutes past the end, or 30 minutes before the start, is not paid. If a law adviser or DOLE says otherwise, remove the buffer in `attendance-requests.ts` (`OVERTIME_CUTOFF`) and update PAY-11.
- Once past the buffer, overtime counts from the scheduled end, so the first 30 minutes are paid with the rest.
