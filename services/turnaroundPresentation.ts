import type { AmsTurnaround, OperationsLiveData } from "./backendApi";
import type { OperationAnnotation } from "./operationsSnapshotCache";

export const standChip = (stand?: string | null, mode?: OperationsLiveData["crew_transport"]) =>
  stand ? `${mode === "bus" ? "Bus" : mode === "walk" ? "Walk" : "Stand"} ${stand}` : null;

function absoluteTime(value?: string | null) {
  if (!value || !/(Z|[+-]\d\d:\d\d)$/i.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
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
