import type { AmsTurnaround, OperationsLiveData, ScheduleDay } from "./backendApi";
import type { OperationAnnotation } from "./operationsSnapshotCache";

export const standChip = (stand?: string | null, mode?: OperationsLiveData["crew_transport"]) =>
  stand ? `${mode === "bus" ? "Bus" : mode === "walk" ? "Walk" : "Stand"} ${stand}` : null;

function absoluteTime(value?: string | null) {
  if (!value || !/(Z|[+-]\d\d:\d\d)$/i.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

function printedClockMinutes(value: string | null): number | null {
  const match = value?.match(/^([01]\d|2[0-3]):?([0-5]\d)$/);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function outstationTurnaroundMinutes(day: ScheduleDay, flightIndex: number): number | null {
  const inbound = day.flights[flightIndex - 1];
  const outbound = day.flights[flightIndex];
  const station = inbound?.arr_airport;
  if (!station || station === "AMS" || station !== outbound?.dep_airport ||
      outbound.sequence !== inbound.sequence + 1 ||
      inbound.movement_kind === "deadhead" || outbound.movement_kind === "deadhead") return null;

  const arrival = absoluteTime(inbound.arrival_at_utc);
  const departure = absoluteTime(outbound.departure_at_utc);
  if (day.duties?.length || day.publication || day.coverage === "published") {
    const assignments = day.duties?.filter((duty) =>
      duty.flight_sequences.includes(inbound.sequence) || duty.flight_sequences.includes(outbound.sequence));
    if (assignments?.length !== 1 ||
        ![inbound, outbound].every((leg) => assignments[0].flight_sequences.includes(leg.sequence))) return null;
  } else {
    if (day.layover?.station === station || day.duty?.overnight_station === station) return null;
    // Legacy PDFs may only have printed clocks. Compare them at the same station without rolling over midnight.
    if (arrival === null || departure === null) {
      const onBlocks = printedClockMinutes(inbound.scheduled_arrival_time);
      const offBlocks = printedClockMinutes(outbound.scheduled_departure_time);
      return onBlocks !== null && offBlocks !== null && offBlocks > onBlocks ? offBlocks - onBlocks : null;
    }
    if (Math.floor(arrival / 86_400_000) !== Math.floor(departure / 86_400_000)) return null;
  }

  if (arrival === null || departure === null || departure <= arrival) return null;
  return Math.floor(departure / 60_000) - Math.floor(arrival / 60_000);
}

export function turnaroundDurationLabel(minutes?: number | null) {
  if (minutes == null) return "—";
  if (minutes <= 60) return `${minutes} min`;
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

export type TurnaroundTimingStatus = "Early" | "On time" | "Delayed";

export function turnaroundTimingStatus(current?: string | null, planned?: string | null): TurnaroundTimingStatus | null {
  const observed = absoluteTime(current);
  const scheduled = absoluteTime(planned);
  if (observed === null || scheduled === null) return null;
  const difference = Math.floor(observed / 60_000) - Math.floor(scheduled / 60_000);
  return difference < 0 ? "Early" : difference > 0 ? "Delayed" : "On time";
}

export function countdownText(value: string | null, now: number, mode: "bmc" | "transport" = "bmc") {
  const stamp = absoluteTime(value);
  if (stamp === null) return null;
  const seconds = Math.ceil((stamp - now) / 1000);
  if (mode === "transport" && seconds <= 0) return "Go now";
  if (seconds < -59) return "Time passed";
  if (seconds <= 0) return "Go now";
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s left`;
}

export type TurnaroundBrief = AmsTurnaround & { timingSource: "Scheduled" | "Live" | "Last known" };

export function selectBrief(
  planned: AmsTurnaround | undefined | null,
  outbound: OperationAnnotation | null,
  inbound: OperationAnnotation | null,
  unconfirmed: boolean
): TurnaroundBrief | null {
  if (!planned) return null;
  for (const [candidate, annotation] of [
    [outbound?.turnaround, outbound], [inbound?.following_turnaround, inbound],
  ] as const) {
    if (candidate?.basis === planned.basis) {
      const observed = (candidate.on_blocks_at && candidate.on_blocks_source !== "scheduled") ||
        (candidate.off_blocks_at && candidate.departure_source === "tobt");
      if (!observed) continue;
      const stale = unconfirmed || annotation?.source === "last_known";
      return { ...candidate, provisional: candidate.provisional || stale, timingSource: stale ? "Last known" : "Live" };
    }
  }
  return { ...planned, timingSource: "Scheduled" };
}
