import type { RosterSource, ScheduleDay, ScheduleFlight } from "@/services/backendApi";

export const rosterSourceNotice = (source?: RosterSource) => {
  if (source?.mode !== "shared") {
    return null;
  }
  if (source.status === "coverage_unavailable") {
    return source.last_successful_refresh
      ? "Flight desk coverage is unavailable. Showing the saved roster where available."
      : "Flight desk has no published duties in this period.";
  }
  if (source.status === "awaiting_refresh") {
    return "Waiting for the first Flight desk refresh.";
  }
  return null;
};

export const rosterCoverageLabel = (day: ScheduleDay) => {
  const labels = [];
  if (day.coverage === "stale") {
    labels.push("Saved roster date · coverage unconfirmed");
  }
  if (day.coverage === "conflict" || day.warnings.includes("roster_publication_conflict")) {
    labels.push("Publication conflict");
  }
  return labels.join(" · ");
};

export const flightMovementLabel = (flight: ScheduleFlight) =>
  flight.movement_kind === "deadhead" ? "Deadhead" :
    flight.movement_kind === "unknown" ? "Movement unconfirmed" : null;

export const formatRosterInstant = (value: string, rosterDate: string) => {
  const time = value.slice(11, 16);
  const date = value.slice(0, 10);
  return date === rosterDate ? `${time} UTC` : `${date} ${time} UTC`;
};
