import type { AmsTurnaround, OperationsLiveData } from "./backendApi";
import type { OperationAnnotation } from "./operationsSnapshotCache";

export const standChip = (stand?: string | null, mode?: OperationsLiveData["crew_transport"]) =>
  stand ? `${mode === "bus" ? "Bus" : mode === "walk" ? "Walk" : "Stand"} ${stand}` : null;

export const aircraftChip = (registration: string | null, type: string | null, planned: string | null) =>
  [registration, type !== planned ? type : null].filter(Boolean).join(" ");

function absoluteTime(value?: string | null) {
  if (!value || !/(Z|[+-]\d\d:\d\d)$/i.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

export function timingLabel(value?: string | null) {
  const stamp = absoluteTime(value);
  if (stamp !== null) return new Date(stamp).toISOString().slice(11, 16) + " UTC";
  return value?.includes("T") ? value.slice(11, 16) + " roster time" : "Unavailable";
}

export function countdownText(value: string | null, now: number) {
  const stamp = absoluteTime(value);
  if (stamp === null) return null;
  const seconds = Math.ceil((stamp - now) / 1000);
  if (seconds < -59) return "Leave time passed";
  if (seconds <= 0) return "Leave now";
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, "0")}s left`;
}

export function selectBrief(
  planned: AmsTurnaround | undefined | null,
  outbound: OperationAnnotation | null,
  inbound: OperationAnnotation | null,
  unconfirmed: boolean
) {
  if (!planned) return null;
  for (const [candidate, annotation] of [
    [outbound?.turnaround, outbound], [inbound?.following_turnaround, inbound],
  ] as const) {
    if (candidate?.basis === planned.basis) {
      return { ...candidate, provisional: candidate.provisional || unconfirmed || annotation?.source === "last_known" };
    }
  }
  return planned;
}
