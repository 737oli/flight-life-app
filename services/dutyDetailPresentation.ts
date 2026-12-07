import type { ScheduleDay } from "./backendApi";

type Duty = NonNullable<ScheduleDay["duties"]>[number];

function durationLabel(minutes: number | null) {
  if (minutes === null || !Number.isSafeInteger(minutes) || minutes < 0) return null;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export function plannedDutyDurations(duty: Duty) {
  const start = Date.parse(duty.start_at_utc);
  const end = duty.end_at_utc ? Date.parse(duty.end_at_utc) : NaN;
  return {
    fdp: durationLabel(duty.reported_fdp_minutes),
    dp: durationLabel((end - start) / 60_000),
  };
}
