import React, { useEffect, useState } from "react";
import { watchDetail } from "@/services/flightChangeMonitor";
import { ActivityIndicator, Modal, ScrollView, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Bus, Footprints, MapPin, Navigation, ParkingCircle, Plane, RefreshCw, X } from "lucide-react-native";
import Colors from "@/constants/Colors";
import { DepartureCountdown, TurnaroundDetails, TurnaroundModal } from "@/components/AmsTurnaround";
import { BriefedCrewPanel } from "@/components/BriefedCrewPanel";
import { selectBrief } from "@/services/turnaroundPresentation";
import type { FlightOperationsResponse, ScheduleDay, ScheduleFlight } from "@/services/backendApi";
import { useTimeDisplay } from "@/services/TimeDisplayProvider";
import { displayTime, providerClock, rosterClock } from "@/services/timeDisplay";
import { getOperationAnnotation } from "@/services/operationsSnapshotCache";
import { aircraftTypeChanged, departureTargetDelay, operationsBadge, previousArrivalPresentation } from "@/services/flightOperationsPresentation";
import type { OperationAnnotation, CachedOperationSnapshot } from "@/services/operationsSnapshotCache";
import { styles } from "./flightDashboardStyles";

export type FlightSelection = {
  day: ScheduleDay;
  flight: ScheduleFlight;
  mode?: "turnaround";
};

export type OperationState = {
  data: FlightOperationsResponse | null;
  loading: boolean;
  error: string | null;
};

type FlightDetailModalProps = {
  brief: ReturnType<typeof selectBrief>;
  canLoadOperations: boolean;
  operationSnapshot?: CachedOperationSnapshot;
  operationState?: OperationState;
  onClose: () => void;
  onRefresh: () => void;
  selection: FlightSelection | null;
  visible: boolean;
};

export function FlightDetailModal(props: FlightDetailModalProps) {
  const { brief, canLoadOperations, onClose, onRefresh, operationState, selection, visible } = props;
  if (selection?.mode === "turnaround") {
    return <TurnaroundModal brief={brief} planned={selection.flight.turnaround} rosterDate={selection.day.date}
      onClose={onClose} visible={visible}
      onRefresh={canLoadOperations && selection.flight.flight_leg_id ? onRefresh : undefined}
      refreshing={operationState?.loading} />;
  }
  return <FullFlightDetail {...props} />;
}

function FullFlightDetail({
  brief,
  canLoadOperations,
  operationSnapshot,
  operationState,
  onClose,
  onRefresh,
  selection,
  visible,
}: FlightDetailModalProps) {
  const { mode } = useTimeDisplay();
  const [crewRevision, setCrewRevision] = useState(0);
  const flight = selection?.flight ?? null;
  const day = selection?.day ?? null;
  const operationsUnavailable = !canLoadOperations || Boolean(operationState?.error);
  const operations = operationsUnavailable ? null : operationState?.data ?? null;
  const departureZone = flight ? day?.station_timezones?.[flight.dep_airport] ?? operations?.scheduled.departure_timezone : null;
  const arrivalZone = flight ? day?.station_timezones?.[flight.arr_airport] : null;
  useEffect(() => {
    if (visible && canLoadOperations && flight?.flight_leg_id && day)
      return watchDetail(flight.flight_leg_id, day.date);
  }, [visible, canLoadOperations, flight?.flight_leg_id, day]);
  const annotation = getOperationAnnotation(operations, operationSnapshot ?? null);
  const sourceBadge = operationsBadge(operations, annotation?.source, operationsUnavailable);
  const walking = !brief ? operations?.walking_start : undefined;
  const transportMode = annotation?.crew_transport;
  const inlineLeave = Boolean(annotation?.parking_position && (transportMode === "bus" || transportMode === "walk"));
  const leaveTime = rosterClock(walking?.at, walking?.time, mode, departureZone, day?.date);
  const leaveCountdown = visible && operations?.eligibility === "eligible" &&
    (operations.minutes_until_departure ?? -1) >= 0 && walking?.at ? (
    <DepartureCountdown until={walking.at} mode="transport" />
  ) : null;
  return (
    <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible={visible}>
      <SafeAreaView style={styles.modalContainer}>
        <View style={[styles.modalHeader, styles.flightModalHeader]}>
          <View style={styles.modalTitleGroup}>
            <Text style={styles.modalTitle}>{flight?.flight_number ?? "Flight"}</Text>
            {flight && day && (
              <>
                <Text style={styles.modalSubtitle}>
                  {flight.dep_airport} {rosterClock(flight.departure_at_utc, flight.scheduled_departure_time, mode, departureZone, day.date)}
                  {" → "}
                  {flight.arr_airport} {rosterClock(flight.arrival_at_utc, flight.scheduled_arrival_time, mode, arrivalZone, day.date)}
                </Text>
                <Text style={styles.modalSubtitle}>
                  {formatShortDate(day.date)} · {flight.aircraft_code ? `Planned ${flight.aircraft_code}` : "Scheduled"}
                </Text>
              </>
            )}
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close flight details" onPress={onClose} style={styles.iconButton}>
            <X color={Colors.light.text} size={22} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalContent}>
          {brief && <View style={styles.detailSection}>
            <Text style={styles.detailSectionTitle}>AMS turnaround</Text>
            <TurnaroundDetails brief={brief} planned={flight?.turnaround} rosterDate={day?.date} />
          </View>}

          <View style={styles.detailSection}>
            <View style={styles.detailSectionHeader}>
              <View style={styles.operationsHeading}>
                <Text accessibilityRole="header" style={[styles.detailSectionTitle, styles.operationsHeadingTitle]}>Operations</Text>
                {sourceBadge && (
                  <Text style={[styles.operationsBadge, sourceBadge === "Live" && styles.operationsBadgeLive]}>{sourceBadge}</Text>
                )}
              </View>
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
            ) : operations || annotation ? (
              <View style={styles.opsDetailList}>
                {!inlineLeave && walking?.time && (
                  <DetailRow
                    icon={MapPin}
                    label={flight?.dep_airport === "AMS" ? "Leave Crew Centre" : "Start walking"}
                    value={leaveTime}
                    trailing={leaveCountdown}
                  />
                )}
                {annotation?.parking_position && (
                  <TransportRow annotation={annotation} trailing={inlineLeave && walking?.time ? (
                    <>
                      <Text accessibilityLabel={`Leave ${leaveTime}`} style={[styles.detailMuted, styles.transportLeaveTime]}>{leaveTime}</Text>
                      {leaveCountdown}
                    </>
                  ) : null} />
                )}
                {!annotation?.parking_position && operations?.eligibility === "eligible" && (
                  <DetailRow icon={ParkingCircle} label="Stand" value="Stand unknown" muted />
                )}
                {annotation && <AnnotationRows annotation={annotation} plannedType={flight?.aircraft_code}
                  zone={departureZone} rosterDate={day?.date} />}
                <OperationsContext annotation={annotation} operations={operations} />
              </View>
            ) : (
              <Text style={styles.detailMuted}>Live operations are available on the day of departure.</Text>
            )}
            {flight && <DepartureTargets annotation={annotation} flight={flight} scheduledDepartureAt={operations?.scheduled.departure_at}
              zone={departureZone} rosterDate={day?.date} />}
          </View>
          {visible && flight && <BriefedCrewPanel key={flight.flight_leg_id} legId={canLoadOperations ? flight.flight_leg_id : null} revision={crewRevision} />}
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

export function DetailRow({
  icon: Icon,
  iconColor,
  label,
  muted = false,
  trailing,
  value,
}: {
  icon: React.ComponentType<{ color?: string; size?: number }>;
  iconColor?: string;
  label: string;
  muted?: boolean;
  trailing?: React.ReactNode;
  value: string;
}) {
  const detail = <Text style={[styles.detailValue, muted && styles.detailValueMuted]}>{value}</Text>;
  return (
    <View style={styles.detailRow}>
      <Icon color={iconColor ?? (muted ? Colors.light.secondary : Colors.light.tint)} size={17} />
      <View style={styles.detailRowContent}>
        <Text style={styles.detailLabel}>{label}</Text>
        {trailing ? (
          <View style={styles.detailValueWithBadge}>
            {detail}
            {trailing}
          </View>
        ) : detail}
      </View>
    </View>
  );
}

function DepartureTargets({ annotation, flight, scheduledDepartureAt, zone, rosterDate }: {
  annotation: OperationAnnotation | null;
  flight: ScheduleFlight | null;
  scheduledDepartureAt?: string | null;
  zone?: string | null;
  rosterDate?: string;
}) {
  const targets = [
    ["TOBT", annotation?.tobt?.trim()], ["TSAT", annotation?.tsat], ["CTOT", annotation?.ctot],
  ] as const;
  return (
    <View style={styles.departureTargets}>
      {targets.map(([label, time]) => (
        <DepartureTarget key={label} label={label} time={time} zone={zone} rosterDate={rosterDate}
          delta={departureTargetDelay(label, time, flight, scheduledDepartureAt)} />
      ))}
    </View>
  );
}

function DepartureTarget({ label, time, delta, zone, rosterDate }: {
  label: string;
  time?: string | null;
  delta?: string | null;
  zone?: string | null;
  rosterDate?: string;
}) {
  const { mode } = useTimeDisplay();
  const value = providerClock(time, mode, zone, rosterDate);
  const spokenValue = time ? value.replace(/Z$/, " UTC").replace(/ LT$/, " local time") : "not provided";
  return (
    <View accessible accessibilityLabel={[label, spokenValue, delta ? `Delayed ${delta}` : null].filter(Boolean).join(", ")} style={styles.departureTarget}>
      <Text style={styles.detailLabel}>{label}</Text>
      <View style={styles.departureTargetValue}>
        <Text style={[styles.detailValue, !time && styles.detailValueMuted]}>{value}</Text>
        {delta && <Text style={[styles.superscript, styles.targetDelay, styles.lateDelta]}>{delta}</Text>}
      </View>
      {delta && <Text style={[styles.operationsBadge, styles.delayedBadge]}>Delayed</Text>}
    </View>
  );
}

function AnnotationRows({ annotation, plannedType, zone, rosterDate }: {
  annotation: OperationAnnotation; plannedType?: string | null; zone?: string | null; rosterDate?: string;
}) {
  return (
    <>
      {annotation.aircraft_registration || annotation.aircraft_type ? (
        <DetailRow
          icon={Plane}
          label="Aircraft"
          value={[annotation.aircraft_registration, annotation.aircraft_type].filter(Boolean).join(" ")}
          trailing={aircraftTypeChanged(plannedType, annotation.aircraft_type) && (
            <Text style={[styles.operationsBadge, styles.aircraftChangedBadge]}>Changed</Text>
          )}
        />
      ) : null}
      <PreviousArrivalRow annotation={annotation} zone={zone} rosterDate={rosterDate} />
    </>
  );
}

function PreviousArrivalRow({ annotation, zone, rosterDate }: {
  annotation: OperationAnnotation; zone?: string | null; rosterDate?: string;
}) {
  const { mode } = useTimeDisplay();
  const estimate = annotation.previous_flight_estimated_on_blocks;
  const live = annotation.source === "live";
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!live || !estimate) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live, estimate]);

  const arrival = previousArrivalPresentation(estimate, annotation.previous_flight_scheduled_arrival, now);
  const timing = arrival && estimate
    ? live ? arrival.remaining : `${providerClock(estimate, mode, zone, rosterDate)} (last estimate)`
    : annotation.previous_flight_arrival ? providerClock(annotation.previous_flight_arrival, mode, zone, rosterDate) : null;
  const value = [annotation.previous_flight_number, timing].filter(Boolean).join(" · ");
  if (!value) return null;
  return (
    <DetailRow
      icon={Navigation}
      label="Previous arrival"
      value={value}
      trailing={arrival?.status && (
        <Text style={[styles.operationsBadge, arrival.status === "Delayed" && styles.delayedBadge]}>{arrival.status}</Text>
      )}
    />
  );
}

function TransportRow({ annotation, trailing }: { annotation: OperationAnnotation; trailing?: React.ReactNode }) {
  const stand = annotation.parking_position;
  if (!stand) return null;
  const mode = annotation.crew_transport;
  const icon = mode === "bus" ? Bus : mode === "walk" ? Footprints : ParkingCircle;
  const iconColor = mode === "bus" ? Colors.light.secondary : mode === "walk" ? "#c5580c" : undefined;
  return <DetailRow icon={icon} iconColor={iconColor} label={mode ? "Crew transport" : "Stand"}
    value={mode === "bus" ? `Bus ${stand}` : mode === "walk" ? `Walk ${stand}` : stand} trailing={trailing} />;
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
  const { mode } = useTimeDisplay();
  if (annotation?.source === "last_known") {
    const captured = displayTime(annotation.captured_at, mode, { device: true, day: true });
    return (
      <Text style={styles.detailMuted}>
        {captured ? `Captured ${captured}. ` : ""}Roster plan is unchanged.
      </Text>
    );
  }

  if (operations?.status === "live_unavailable") {
    return <Text style={styles.detailMuted}>Live data unavailable. Roster plan is unchanged.</Text>;
  }

  if (operations?.eligibility === "outside_window") {
    return (
      <Text style={styles.detailMuted}>
        {operations.operations_window === "same_day" ? "Live operations are available on the day of departure (Amsterdam time)."
          : `Live enrichment opens ${operations.operations_window_minutes} min before departure.`}
      </Text>
    );
  }

  if (!annotation) {
    return null;
  }

  const missingFields = [
    annotation.parking_position ? null : "stand",
    annotation.previous_flight_arrival || annotation.previous_flight_number || annotation.previous_flight_estimated_on_blocks
      ? null : "previous arrival",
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
