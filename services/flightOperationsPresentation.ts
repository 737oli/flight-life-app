import type { FlightOperationsResponse, ScheduleFlight } from "./backendApi";
import type { OperationAnnotation } from "./operationsSnapshotCache";

export function operationsBadge(
  operations: FlightOperationsResponse | null,
  source: OperationAnnotation["source"] | undefined,
  unavailable: boolean,
) {
  if (source === "last_known") return "Last known";
  if (unavailable || operations?.status === "live_unavailable") return "Live unavailable";
  if (!operations) return null;
  if (operations.status === "ok" && operations.eligibility === "eligible" && source === "live") return "Live";
  return "Scheduled";
}

function zonedInstant(value?: string | null) {
  return value && /T.*(?:Z|[+-]\d\d:\d\d)$/i.test(value) && Number.isFinite(Date.parse(value))
    ? value : undefined;
}

type RosterDeparture = Pick<ScheduleFlight, "departure_at_utc" | "operations_departure_at"> | null;

function rosterDepartureInstant(flight: RosterDeparture, scheduledDepartureAt?: string | null) {
  return zonedInstant(flight?.departure_at_utc) ?? zonedInstant(flight?.operations_departure_at) ??
    zonedInstant(scheduledDepartureAt);
}

export function compactUtcTarget(time: string) {
  const instant = zonedInstant(time);
  return instant ? `${new Date(instant).toISOString().slice(11, 16)}Z` : null;
}

export function previousArrivalPresentation(estimated?: string | null, scheduled?: string | null, now = Date.now()) {
  const estimate = zonedInstant(estimated);
  if (!estimate) return null;
  const deadline = Date.parse(estimate);
  const planned = zonedInstant(scheduled);
  const minutes = Math.max(0, Math.ceil((deadline - now) / 60_000));
  const hours = Math.floor(minutes / 60);
  return {
    remaining: hours ? `${hours}h ${minutes % 60}m left` : `${minutes}m left`,
    status: !planned ? null : deadline - Date.parse(planned) > 5 * 60_000 ? "Delayed" : "On time",
  };
}

export function departureTargetDelay(
  target: "TOBT" | "TSAT" | "CTOT",
  time: string | null | undefined,
  flight: RosterDeparture,
  scheduledDepartureAt?: string | null,
) {
  const planned = rosterDepartureInstant(flight, scheduledDepartureAt);
  const slot = zonedInstant(time);
  if (!planned || !slot) return null;

  const plannedAt = Date.parse(planned);
  const slotAt = Date.parse(slot);
  const elapsed = target === "TOBT"
    ? Math.floor(slotAt / 60_000) - Math.floor(plannedAt / 60_000)
    : Math.floor((slotAt - plannedAt) / 60_000);
  const allowance = { TOBT: 0, TSAT: 5, CTOT: 15 }[target];
  const delay = elapsed - allowance;
  if (delay < 1) return null;
  if (delay < 60) return `+${delay}′`;
  return `+${String(Math.floor(delay / 60)).padStart(2, "0")}:${String(delay % 60).padStart(2, "0")}`;
}

const aircraftTypeAliases: Readonly<Record<string, string>> = {
  E190: "E90", EMBRAER190: "E90",
  E75: "E7W", E75L: "E7W", E175: "E7W", EMBRAER175: "E7W",
  E295: "295", E195E2: "295", EMBRAER195E2: "295",
};

function comparableAircraftType(value?: string | null) {
  const code = value?.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return code ? aircraftTypeAliases[code] ?? code : null;
}

export function aircraftTypeChanged(planned?: string | null, assigned?: string | null) {
  const expected = comparableAircraftType(planned);
  const observed = comparableAircraftType(assigned);
  return expected !== null && observed !== null && expected !== observed;
}

export function aircraftChips(registration: string | null, type: string | null, planned: string | null) {
  return [
    registration ? { label: registration, tone: "neutral" } : null,
    type ? { label: type, tone: aircraftTypeChanged(planned, type) ? "warning" : "neutral" } : null,
  ];
}
