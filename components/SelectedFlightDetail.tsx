import React, { useEffect, useState } from "react";
import { briefFor, FlightDetailModal, type FlightSelection, type OperationState } from "./FlightDetailModal";
import { readOperations } from "@/services/flightChangeMonitor";
import { useBackendOnline } from "@/services/useBackendOnline";

export function SelectedFlightDetail({ day, flight, mode, onClose }: FlightSelection & { onClose: () => void }) {
  const [revision, refresh] = useState(0);
  const [states, setStates] = useState<Record<number, OperationState>>({});
  const online = useBackendOnline();
  useEffect(() => {
    if (!online) {
      setStates({});
      return;
    }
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
  }, [flight, revision, online]);
  return <FlightDetailModal visible selection={{ day, flight, mode }} canLoadOperations={online} onClose={onClose}
    brief={briefFor(day, flight, online ? states : {}, {}, !online)} operationState={online ? states[flight.flight_leg_id ?? -1] : undefined}
    onRefresh={() => refresh(n => n + 1)} />;
}
