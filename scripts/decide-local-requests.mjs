import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

/** @param {string[]} cutoffIds */
export function decideLocalRequests(cutoffIds) {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "")) {
    throw new Error("Request fixtures require local Supabase.");
  }
  const desktopDocker = join(process.env.LOCALAPPDATA ?? "", "Programs", "DockerDesktop", "resources", "bin", "docker.exe");
  const docker = process.platform === "win32" && existsSync(desktopDocker) ? desktopDocker : "docker";
  execFileSync(docker, ["exec", "-i", "supabase_db_acme-enterprises", "psql", "-U", "postgres", "-d", "postgres", "-q", "-v", "ON_ERROR_STOP=1", "-v", `cutoff_ids=${cutoffIds.join(",")}`], {
    input: `
      begin;
      select set_config('request.jwt.claims',
        json_build_object('role', 'authenticated', 'aal', 'aal2', 'sub', (
          select a.user_id from public.admin_accounts a join public.roles r on r.id = a.role_id
          where r.is_super_admin and a.archived_at is null order by a.created_at limit 1
        ))::text, true);

      create temp view prior_days as
        select d.*, c.id as cutoff_id, s.work_start, s.work_end, s.rest_days, m.late, m.undertime
        from public.attendance_days d join public.cutoffs c on d.work_date between c.period_start and c.period_end
        cross join public.payroll_settings s cross join lateral public.attendance_short_minutes(d, s) m
        where c.id = any(string_to_array(:'cutoff_ids', ',')::uuid[]) and c.archived_at is null and d.archived_at is null;

      select public.decide_day_request(id, cutoff_id, updated_at, 'approved') from prior_days
        where (day_decision is null or day_request_off <>
          (status in ('present', 'half_day') and public.attendance_is_day_off(work_date, rest_days)))
          and (public.attendance_is_day_request(status)
            or (status = 'present' and public.attendance_is_day_off(work_date, rest_days)));
      select public.decide_time_request(id, cutoff_id, updated_at, 'late', 'with_deduction')
        from prior_days where late > 0 and late_decision is null;
      select public.decide_time_request(id, cutoff_id, updated_at, 'undertime', 'with_deduction')
        from prior_days where undertime > 0 and undertime_decision is null;
      select public.decide_day_overtime(id, cutoff_id, updated_at, 'approved',
        public.attendance_overtime_minutes(status, case when field_day or num_nonnulls(morning_in, morning_out, afternoon_in, afternoon_out) = 4 then morning_in end, coalesce(afternoon_out, morning_out), work_start, work_end, ends_next_day, field_day), 'Work outside the schedule')
        from prior_days where overtime_decision is null and public.attendance_overtime_minutes(status, case when field_day or num_nonnulls(morning_in, morning_out, afternoon_in, afternoon_out) = 4 then morning_in end, coalesce(afternoon_out, morning_out), work_start, work_end, ends_next_day, field_day) > 0;
      select public.decide_cash_advance(a.id, a.cutoff_id, a.updated_at, 'approved')
        from public.cash_advances a join public.cutoffs c on a.cutoff_id = c.id
        where c.id = any(string_to_array(:'cutoff_ids', ',')::uuid[]) and a.archived_at is null and a.decision is null;
      commit;
    `,
    stdio: ["pipe", "ignore", "inherit"],
  });
}
