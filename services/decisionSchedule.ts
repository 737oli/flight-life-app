import type { ScheduleDay, ScheduleResponse } from "@/services/backendApi";
import { homeBaseDecisionCandidateDays } from "@/services/decisionPresentation";

export type DecisionScheduleRange = {
  startDate: string;
  endDate: string;
};

export const localIsoDate = (now = new Date()) => {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const amsterdamIsoDate = (now = new Date()) => {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Europe/Amsterdam",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  return ["year", "month", "day"]
    .map((type) => parts.find((part) => part.type === type)?.value)
    .join("-");
};

export const currentRosterRange = (schedule: ScheduleResponse): DecisionScheduleRange | null => {
  const period = schedule.roster_source?.mode === "shared"
    ? schedule.roster_source.covered_period
    : { start: schedule.last_import?.period_start, end: schedule.last_import?.period_end };
  if (schedule.status === "empty" || !period?.start || !period.end) {
    return null;
  }
  return { startDate: period.start, endDate: period.end };
};

export const currentRosterDecisionRange = (
  seedSchedule: ScheduleResponse,
  todayIso = seedSchedule.roster_source?.mode === "shared" ? amsterdamIsoDate() : localIsoDate()
): DecisionScheduleRange | null => {
  const range = currentRosterRange(seedSchedule);
  if (!range) {
    return null;
  }

  const startDate = range.startDate > todayIso ? range.startDate : todayIso;
  return startDate > range.endDate ? null : { startDate, endDate: range.endDate };
};

export const upcomingHomeBaseDecisionCandidateDays = (
  days: ScheduleDay[],
  options: { homeBaseAirport?: string; todayIso?: string } = {}
) => {
  const todayIso = options.todayIso ?? localIsoDate();
  return homeBaseDecisionCandidateDays(days, options.homeBaseAirport).filter(
    (day) => day.date >= todayIso
  );
};
