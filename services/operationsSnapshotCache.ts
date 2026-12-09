import AsyncStorage from "@react-native-async-storage/async-storage";
import {cloudBuild} from "./hostedSession";

import type {
  FlightOperationsResponse,
  OperationsLiveData,
  OperationsWalkingStart,
  AmsTurnaround,
  ScheduleFlight,
} from "@/services/backendApi";

const OPERATIONS_SNAPSHOT_CACHE_KEY = "flightLife.operationsSnapshots.v1";

export type OperationAnnotationSource = "live" | "last_known";

export type OperationAnnotation = {
  source: OperationAnnotationSource;
  captured_at: string | null;
  flight_leg_id: number;
  schedule_key?: string;
  parking_position: string | null;
  crew_transport?: OperationsLiveData["crew_transport"];
  tobt?: string | null;
  turnaround?: AmsTurnaround | null;
  following_turnaround?: AmsTurnaround | null;
  ctot: string | null;
  tsat: string | null;
  previous_flight_arrival: string | null;
  previous_flight_number?: string | null;
  previous_flight_estimated_on_blocks?: string | null;
  previous_flight_estimated_arrival?: string | null;
  previous_flight_scheduled_arrival?: string | null;
  aircraft_registration: string | null;
  aircraft_type: string | null;
  scheduled_departure: string | null;
  latest_departure: string | null;
  scheduled_arrival: string | null;
  latest_arrival: string | null;
  departure_delay_minutes: number | null;
  arrival_delay_minutes: number | null;
  walking_start: OperationsWalkingStart | null;
};

export type CachedOperationSnapshot = OperationAnnotation & {
  source: "last_known";
};

type OperationSnapshotStore = Record<string, CachedOperationSnapshot>;
let snapshotWrites: Promise<void> = Promise.resolve();

function queueSnapshotWrite(write: () => Promise<void>) {
  const pending = snapshotWrites.then(write);
  snapshotWrites = pending.catch(() => {});
  return pending;
}

export const getOperationAnnotation = (
  operations: FlightOperationsResponse | null,
  snapshot: CachedOperationSnapshot | null
): OperationAnnotation | null => {
  const liveAnnotation = operations ? buildLiveOperationAnnotation(operations) : null;
  return liveAnnotation ?? snapshot;
};

export const buildLiveOperationAnnotation = (
  operations: FlightOperationsResponse,
  capturedAt = new Date().toISOString()
): OperationAnnotation | null => {
  if (!operations.live) {
    return null;
  }

  return {
    source: "live",
    captured_at: capturedAt,
    flight_leg_id: operations.flight_leg_id,
    schedule_key: scheduleKey(operations.scheduled.departure_date, operations.scheduled.flight_number,
      operations.scheduled.dep_airport, operations.scheduled.arr_airport, operations.scheduled.departure_time),
    walking_start: operations.walking_start,
    turnaround: operations.turnaround,
    following_turnaround: operations.following_turnaround,
    ...annotationFieldsFromLive(operations.live),
  };
};

function scheduleKey(date: string, number: string, from: string, to: string, time: string | null) {
  return [date, number, from, to, time].join("|");
}

export function snapshotMatchesFlight(snapshot: CachedOperationSnapshot, flight: ScheduleFlight, day: string) {
  // Pre-turnaround snapshots only contain historical annotations, not movement instructions.
  return !snapshot.schedule_key || snapshot.schedule_key === scheduleKey(
    flight.departure_at_utc?.slice(0, 10) ?? day, flight.flight_number, flight.dep_airport, flight.arr_airport,
    flight.scheduled_departure_time);
}

export const saveOperationSnapshot = async (
  operations: FlightOperationsResponse
): Promise<CachedOperationSnapshot | null> => {
  if (cloudBuild()) return null;
  const annotation = buildLiveOperationAnnotation(operations);
  if (!annotation) {
    return null;
  }

  const snapshot: CachedOperationSnapshot = {
    ...annotation,
    source: "last_known",
  };
  await queueSnapshotWrite(async () => {
    const snapshots = await loadOperationSnapshotStore();
    snapshots[String(snapshot.flight_leg_id)] = snapshot;
    await AsyncStorage.setItem(OPERATIONS_SNAPSHOT_CACHE_KEY, JSON.stringify(snapshots));
  });
  return snapshot;
};

export const loadOperationSnapshots = async (
  flightLegIds?: number[]
): Promise<Record<number, CachedOperationSnapshot>> => {
  const snapshots = await loadOperationSnapshotStore();
  const allowedIds = flightLegIds ? new Set(flightLegIds.map(String)) : null;

  return Object.entries(snapshots).reduce<Record<number, CachedOperationSnapshot>>(
    (accumulator, [key, snapshot]) => {
      if (!allowedIds || allowedIds.has(key)) {
        accumulator[Number(key)] = snapshot;
      }
      return accumulator;
    },
    {}
  );
};

export const clearOperationSnapshots = async (): Promise<void> => {
  await queueSnapshotWrite(() => AsyncStorage.removeItem(OPERATIONS_SNAPSHOT_CACHE_KEY));
};

export const deriveDelayMinutes = (
  explicitDelay: number | null | undefined,
  scheduledTime: string | null | undefined,
  latestTime: string | null | undefined
): number | null => {
  if (typeof explicitDelay === "number") {
    return explicitDelay;
  }
  return differenceMinutes(scheduledTime, latestTime);
};

export const formatSignedMinutes = (minutes: number): string =>
  `${minutes > 0 ? "+" : ""}${minutes} min`;

const annotationFieldsFromLive = (live: OperationsLiveData) => ({
  parking_position: live.parking_position,
  crew_transport: live.crew_transport,
  tobt: live.tobt,
  ctot: live.ctot,
  tsat: live.tsat,
  previous_flight_arrival: live.previous_flight_arrival,
  previous_flight_number: live.previous_flight_number,
  previous_flight_estimated_on_blocks: live.previous_flight_estimated_on_blocks,
  previous_flight_estimated_arrival: live.previous_flight_estimated_arrival,
  previous_flight_scheduled_arrival: live.previous_flight_scheduled_arrival,
  aircraft_registration: live.aircraft_registration,
  aircraft_type: live.aircraft_type,
  scheduled_departure: live.scheduled_departure,
  latest_departure: live.latest_departure,
  scheduled_arrival: live.scheduled_arrival,
  latest_arrival: live.latest_arrival,
  departure_delay_minutes: deriveDelayMinutes(
    live.delay_minutes,
    live.scheduled_departure,
    live.latest_departure
  ),
  arrival_delay_minutes: differenceMinutes(live.scheduled_arrival, live.latest_arrival),
});

const loadOperationSnapshotStore = async (): Promise<OperationSnapshotStore> => {
  if (cloudBuild()) return {};
  const value = await AsyncStorage.getItem(OPERATIONS_SNAPSHOT_CACHE_KEY);
  if (!value) {
    return {};
  }

  try {
    const parsed = JSON.parse(value) as OperationSnapshotStore;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
};

const differenceMinutes = (
  scheduledTime: string | null | undefined,
  latestTime: string | null | undefined
) => {
  if (!scheduledTime || !latestTime) {
    return null;
  }

  const scheduled = new Date(scheduledTime);
  const latest = new Date(latestTime);
  if (Number.isNaN(scheduled.getTime()) || Number.isNaN(latest.getTime())) {
    return null;
  }

  return Math.round((latest.getTime() - scheduled.getTime()) / 60000);
};
