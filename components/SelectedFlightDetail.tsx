import React, { useEffect, useState } from "react";
import { briefFor, FlightDetailModal, type OperationState } from "./FlightDetailModal";
import type { ScheduleDay, ScheduleFlight } from "@/services/backendApi";
import { readOperations } from "@/services/flightChangeMonitor";

export function SelectedFlightDetail({day, flight, onClose}: {day: ScheduleDay; flight: ScheduleFlight; onClose: () => void}) {
  const [revision, refresh] = useState(0);
  const [states, setStates] = useState<Record<number, OperationState>>({});
  useEffect(() => {
    let active = true;
    for (const id of new Set([flight.flight_leg_id, flight.turnaround?.inbound_id, flight.turnaround?.outbound_id])) {
      if (!id) continue;
      setStates(s => ({ ...s, [id]: { data: s[id]?.data ?? null, loading: true, error: null } }));
      void readOperations(id).then(data => {
        if (active) setStates(s => ({ ...s, [id]: { data, loading: false, error: null } }));
      }, () => {
        if (active) setStates(s => ({ ...s, [id]: { data: null, loading: false, error: "Operations unavailable" } }));
      });
    }
    return () => { active = false; };
  }, [flight, revision]);
  return <FlightDetailModal visible selection={{ day, flight }} canLoadOperations onClose={onClose}
    brief={briefFor(day, flight, states, {}, false)} operationState={states[flight.flight_leg_id ?? -1]}
    onRefresh={() => refresh(n => n + 1)} />;
}
