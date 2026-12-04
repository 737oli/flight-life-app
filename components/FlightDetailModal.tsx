import React, { useEffect, useRef, useState } from "react";
import { watchDetail } from "@/services/flightChangeMonitor";
import { ActivityIndicator, Modal, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Activity, CheckCircle, Clock, MapPin, Navigation, ParkingCircle, Plane, RefreshCw, X, Zap } from "lucide-react-native";
import Colors from "@/constants/Colors";
import { TurnaroundDetails } from "@/components/AmsTurnaround";
import { BriefedCrewPanel } from "@/components/BriefedCrewPanel";
import { selectBrief, timingLabel } from "@/services/turnaroundPresentation";
import type { FlightOperationsResponse, ScheduleDay, ScheduleFlight } from "@/services/backendApi";
import { formatRosterTime } from "@/services/schedulePresentation";
import { formatRosterInstant } from "@/services/rosterPresentation";
import { getOperationAnnotation, formatSignedMinutes } from "@/services/operationsSnapshotCache";
import type { OperationAnnotation, CachedOperationSnapshot } from "@/services/operationsSnapshotCache";
import { styles } from "./flightDashboardStyles";

export type FlightSelection = {
  day: ScheduleDay;
  flight: ScheduleFlight;
  focusTurnaround?: boolean;
};

export type OperationState = {
  data: FlightOperationsResponse | null;
  loading: boolean;
  error: string | null;
};

export function FlightDetailModal({
  brief,
  canLoadOperations,
  operationSnapshot,
  operationState,
  onClose,
  onRefresh,
  selection,
  visible,
}: {
  brief: ReturnType<typeof selectBrief>;
  canLoadOperations: boolean;
  operationSnapshot?: CachedOperationSnapshot;
  operationState?: OperationState;
  onClose: () => void;
  onRefresh: () => void;
  selection: FlightSelection | null;
  visible: boolean;
}) {
  const [crewRevision, setCrewRevision] = useState(0);
  const flight = selection?.flight ?? null;
  const day = selection?.day ?? null;
  const operations = operationState?.data ?? null;
  useEffect(() => {
    if (visible && canLoadOperations && flight?.flight_leg_id && day)
      return watchDetail(flight.flight_leg_id, day.date);
  }, [visible, canLoadOperations, flight?.flight_leg_id, day]);
  const annotation = getOperationAnnotation(operations, operationSnapshot ?? null);
  const scroll = useRef<ScrollView>(null);
  const initialScroll = useRef(Boolean(selection?.focusTurnaround));

  return (
    <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible={visible}>
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <View style={styles.modalTitleGroup}>
            <Text style={styles.modalTitle}>{flight?.flight_number ?? "Flight"}</Text>
            {flight && (
              <Text style={styles.modalSubtitle}>
                {flight.dep_airport} {formatRosterTime(flight.scheduled_departure_time)} →{" "}
                {flight.arr_airport} {formatRosterTime(flight.scheduled_arrival_time)}
              </Text>
            )}
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close flight details" onPress={onClose} style={styles.iconButton}>
            <X color={Colors.light.text} size={22} />
          </TouchableOpacity>
        </View>

        <ScrollView ref={scroll} contentContainerStyle={styles.modalContent}>
          {flight && day && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Roster Plan</Text>
              <DetailRow icon={Plane} label="Route" value={`${flight.dep_airport} → ${flight.arr_airport}`} />
              <DetailRow
                icon={Clock}
                label="Scheduled"
                value={flight.departure_at_utc && flight.arrival_at_utc
                  ? `${formatRosterInstant(flight.departure_at_utc, day.date)} → ${formatRosterInstant(flight.arrival_at_utc, day.date)}`
                  : `${formatShortDate(day.date)} ${formatRosterTime(flight.scheduled_departure_time)}-${formatRosterTime(flight.scheduled_arrival_time)}`}
              />
              {flight.aircraft_code && (
                <DetailRow icon={Activity} label="Planned aircraft" value={flight.aircraft_code} />
              )}
            </View>
          )}

          {brief && <View style={styles.detailSection} onLayout={(event) => {
            if (!initialScroll.current) return;
            initialScroll.current = false;
            const y = event.nativeEvent.layout.y;
            requestAnimationFrame(() => scroll.current?.scrollTo({ y, animated: false }));
          }}><TurnaroundDetails brief={brief} /></View>}

          <View style={styles.detailSection}>
            <View style={styles.detailSectionHeader}>
              <Text style={styles.detailSectionTitle}>Operations</Text>
              {canLoadOperations && flight?.flight_leg_id && (
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Refresh flight operations"
                  disabled={operationState?.loading}
                  onPress={() => { onRefresh(); setCrewRevision(n => n + 1); }}
                  style={styles.refreshButton}
                >
                  {operationState?.loading ? (
                    <ActivityIndicator color={Colors.light.tint} size="small" />
                  ) : (
                    <RefreshCw color={Colors.light.tint} size={16} />
                  )}
                </TouchableOpacity>
              )}
            </View>

            {!canLoadOperations && !annotation ? (
              <Text style={styles.detailMuted}>Backend unavailable. Planned schedule is shown from cache.</Text>
            ) : operationState?.loading && !annotation ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator color={Colors.light.secondary} size="small" />
                <Text style={styles.detailMuted}>Loading operations...</Text>
              </View>
            ) : operationState?.error && !annotation ? (
              <Text style={styles.detailMuted}>{operationState.error}</Text>
            ) : operations ? (
              <View style={styles.opsDetailList}>
                <DetailRow
                  icon={CheckCircle}
                  label="Source"
                  value={labelForOperationsStatus(operations, annotation)}
                />
                {!brief && operations.walking_start.time && (
                  <DetailRow
                    icon={MapPin}
                    label={flight?.dep_airport === "AMS" ? "Leave Crew Centre" : "Start walking"}
                    value={`${operations.walking_start.at ? timingLabel(operations.walking_start.at) : formatRosterTime(operations.walking_start.time)} (${operations.walking_start.buffer_minutes} min buffer)`}
                  />
                )}
                {annotation?.latest_departure || annotation?.scheduled_departure ? (
                  <DetailTimeRow
                    icon={Clock}
                    label="Departure"
                    plannedValue={formatOpsTime(
                      annotation.scheduled_departure ?? operations.scheduled.departure_time
                    )}
                    revisedValue={annotation.latest_departure ? formatOpsTime(annotation.latest_departure) : null}
                    deviationMinutes={annotation.departure_delay_minutes}
                  />
                ) : null}
                {annotation?.latest_arrival || annotation?.scheduled_arrival ? (
                  <DetailTimeRow
                    icon={Clock}
                    label="Arrival"
                    plannedValue={formatOpsTime(
                      annotation.scheduled_arrival ?? operations.scheduled.arrival_time
                    )}
                    revisedValue={annotation.latest_arrival ? formatOpsTime(annotation.latest_arrival) : null}
                    deviationMinutes={annotation.arrival_delay_minutes}
                  />
                ) : null}
                {annotation?.parking_position ? (
                  <TransportRow annotation={annotation} />
                ) : operations.eligibility === "eligible" ? (
                  <DetailRow icon={ParkingCircle} label="Stand" value="Stand unknown" muted />
                ) : null}
                {annotation?.aircraft_registration || annotation?.aircraft_type ? (
                  <DetailRow
                    icon={Plane}
                    label="Aircraft"
                    value={[annotation?.aircraft_registration, annotation?.aircraft_type].filter(Boolean).join(" ")}
                  />
                ) : null}
                {annotation?.tobt && <DetailRow icon={Zap} label="TOBT" value={formatOpsTime(annotation.tobt)} />}
                {annotation?.tsat && <DetailRow icon={Zap} label="TSAT" value={formatOpsTime(annotation.tsat)} />}
                {annotation?.ctot && <DetailRow icon={Zap} label="CTOT" value={formatOpsTime(annotation.ctot)} />}
                {typeof annotation?.departure_delay_minutes === "number" && (
                  <DetailRow
                    icon={Clock}
                    label="Departure delay"
                    value={formatSignedMinutes(annotation.departure_delay_minutes)}
                  />
                )}
                {typeof annotation?.arrival_delay_minutes === "number" && annotation.arrival_delay_minutes !== 0 && (
                  <DetailRow
                    icon={Clock}
                    label="Arrival delay"
                    value={formatSignedMinutes(annotation.arrival_delay_minutes)}
                  />
                )}
                {annotation?.previous_flight_arrival && (
                  <DetailRow
                    icon={Navigation}
                    label="Previous arrival"
                    value={formatOpsTime(annotation.previous_flight_arrival)}
                  />
                )}
                <OperationsContext annotation={annotation} operations={operations} />
              </View>
            ) : annotation ? (
              <View style={styles.opsDetailList}>
                <DetailRow icon={CheckCircle} label="Source" value={labelForOperationsStatus(null, annotation)} />
                <CachedAnnotationRows annotation={annotation} />
                <OperationsContext annotation={annotation} operations={null} />
              </View>
            ) : (
              <Text style={styles.detailMuted}>Live operations are loaded for flights in the 90-minute window.</Text>
            )}
          </View>
          {visible && flight && <BriefedCrewPanel key={flight.flight_leg_id} legId={canLoadOperations ? flight.flight_leg_id : null} revision={crewRevision} />}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export function DetailRow({
  icon: Icon,
  label,
  muted = false,
  value,
}: {
  icon: React.ComponentType<{ color?: string; size?: number }>;
  label: string;
  muted?: boolean;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <Icon color={muted ? Colors.light.secondary : Colors.light.tint} size={17} />
      <View style={styles.detailRowContent}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={[styles.detailValue, muted && styles.detailValueMuted]}>{value}</Text>
      </View>
    </View>
  );
}

function DetailTimeRow({
  deviationMinutes,
  icon: Icon,
  label,
  plannedValue,
  revisedValue,
}: {
  deviationMinutes: number | null;
  icon: React.ComponentType<{ color?: string; size?: number }>;
  label: string;
  plannedValue: string;
  revisedValue: string | null;
}) {
  const showDeviation = typeof deviationMinutes === "number" && deviationMinutes !== 0;
  const primaryValue = revisedValue || plannedValue;

  return (
    <View style={styles.detailRow}>
      <Icon color={showDeviation ? Colors.light.warning : Colors.light.tint} size={17} />
      <View style={styles.detailRowContent}>
        <Text style={styles.detailLabel}>{label}</Text>
        <Text style={[styles.detailValue, showDeviation && styles.detailValueWarning]}>
          {primaryValue}
          {showDeviation && (
            <Text style={styles.superscript}> {formatSignedMinutes(deviationMinutes)}</Text>
          )}
        </Text>
        {revisedValue && revisedValue !== plannedValue && (
          <Text style={styles.detailMuted}>Roster {plannedValue}</Text>
        )}
      </View>
    </View>
  );
}

function CachedAnnotationRows({ annotation }: { annotation: OperationAnnotation }) {
  return (
    <>
      {annotation.latest_departure || annotation.scheduled_departure ? (
        <DetailTimeRow
          icon={Clock}
          label="Departure"
          plannedValue={formatOpsTime(annotation.scheduled_departure)}
          revisedValue={annotation.latest_departure ? formatOpsTime(annotation.latest_departure) : null}
          deviationMinutes={annotation.departure_delay_minutes}
        />
      ) : null}
      {annotation.latest_arrival || annotation.scheduled_arrival ? (
        <DetailTimeRow
          icon={Clock}
          label="Arrival"
          plannedValue={formatOpsTime(annotation.scheduled_arrival)}
          revisedValue={annotation.latest_arrival ? formatOpsTime(annotation.latest_arrival) : null}
          deviationMinutes={annotation.arrival_delay_minutes}
        />
      ) : null}
      {annotation.parking_position && (
        <TransportRow annotation={annotation} />
      )}
      {annotation.tobt && <DetailRow icon={Zap} label="TOBT" value={formatOpsTime(annotation.tobt)} />}
      {annotation.tsat && <DetailRow icon={Zap} label="TSAT" value={formatOpsTime(annotation.tsat)} />}
      {annotation.ctot && <DetailRow icon={Zap} label="CTOT" value={formatOpsTime(annotation.ctot)} />}
      {annotation.aircraft_registration || annotation.aircraft_type ? (
        <DetailRow
          icon={Plane}
          label="Aircraft"
          value={[annotation.aircraft_registration, annotation.aircraft_type].filter(Boolean).join(" ")}
        />
      ) : null}
      {annotation.previous_flight_arrival && (
        <DetailRow
          icon={Navigation}
          label="Previous arrival"
          value={formatOpsTime(annotation.previous_flight_arrival)}
        />
      )}
    </>
  );
}

function TransportRow({ annotation }: { annotation: OperationAnnotation }) {
  const stand = annotation.parking_position;
  if (!stand) return null;
  const mode = annotation.crew_transport;
  return <DetailRow icon={ParkingCircle} label={mode ? "Crew transport" : "Stand"}
    value={mode === "bus" ? `C02 → stand ${stand}` : mode === "walk" ? `Walk to ${stand}` : stand} />;
}

export function briefFor(day: ScheduleDay, flight: ScheduleFlight, states: Record<number, OperationState>,
                  snapshots: Record<number, CachedOperationSnapshot>, offline: boolean) {
  const plan = flight.turnaround;
  if (!plan) return null;
  const annotationFor = (id: number) => getOperationAnnotation(
    offline ? null : states[id]?.data ?? null, snapshots[id] ?? null);
  return selectBrief(plan, annotationFor(plan.outbound_id), annotationFor(plan.inbound_id),
    offline || day.coverage === "stale" || day.coverage === "conflict");
}

function OperationsContext({
  annotation,
  operations,
}: {
  annotation: OperationAnnotation | null;
  operations: FlightOperationsResponse | null;
}) {
  if (annotation?.source === "last_known") {
    return (
      <Text style={styles.detailMuted}>
        Last-known live annotation{annotation.captured_at ? ` from ${formatCapturedAt(annotation.captured_at)}` : ""}.
        Roster plan is unchanged.
      </Text>
    );
  }

  if (operations?.status === "live_unavailable") {
    return <Text style={styles.detailMuted}>Live data unavailable. Roster plan is unchanged.</Text>;
  }

  if (operations?.eligibility === "outside_window") {
    return (
      <Text style={styles.detailMuted}>
        Live enrichment opens {operations.operations_window_minutes} min before departure.
      </Text>
    );
  }

  if (!annotation) {
    return null;
  }

  const missingFields = [
    annotation.parking_position ? null : "stand",
    annotation.ctot ? null : "CTOT",
    annotation.tsat ? null : "TSAT",
    annotation.previous_flight_arrival ? null : "previous arrival",
  ].filter((field): field is string => Boolean(field));

  if (missingFields.length === 0) {
    return null;
  }

  return <Text style={styles.detailMuted}>Unavailable: {missingFields.join(", ")}</Text>;
}

export const formatShortDate = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00`).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });

export const formatOpsTime = (value: string | null | undefined) => {
  if (!value) {
    return "";
  }
  if (/^\d{4}$/.test(value)) {
    return formatRosterTime(value);
  }
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) {
    return timingLabel(value);
  }
  return value;
};

const formatCapturedAt = (value: string) => {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    return value;
  }
  return parsed.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
};

const labelForOperationsStatus = (
  operations: FlightOperationsResponse | null,
  annotation: OperationAnnotation | null
) => {
  if (annotation?.source === "last_known") {
    return "Last-known live annotation";
  }
  if (operations?.status === "ok") {
    return "Live annotation";
  }
  if (operations?.status === "live_unavailable") {
    return "Live unavailable";
  }
  if (operations?.eligibility === "outside_window") {
    return "Scheduled baseline";
  }
  return operations?.status.replace(/_/g, " ") ?? "Operations";
};
