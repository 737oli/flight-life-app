import Colors from "@/constants/Colors";
import { AiAdvisorPanel } from "@/components/AiAdvisorPanel";
import { TurnaroundDetails, TurnaroundReference } from "@/components/AmsTurnaround";
import { aircraftChip, selectBrief, standChip, timingLabel } from "@/services/turnaroundPresentation";
import {
  fetchFlightOperations,
  fetchNextSevenDaysSchedule,
  fetchStayVsHomeDecision,
  FlightOperationsResponse,
  ScheduleDay,
  ScheduleFlight,
  StayVsHomeDecision,
} from "@/services/backendApi";
import {
  arrivalStationForDay,
  choiceLabel,
  decisionNeedsAttention,
  decisionReasoningItems,
  formatDisplayDate,
  homeBaseDecisionCandidateDays,
  recommendationLabel,
} from "@/services/decisionPresentation";
import {
  buildScheduleDayCardModel,
  formatRosterTime,
} from "@/services/schedulePresentation";
import {
  CachedOperationSnapshot,
  formatSignedMinutes,
  getOperationAnnotation,
  loadOperationSnapshots,
  OperationAnnotation,
  saveOperationSnapshot,
  snapshotMatchesFlight,
} from "@/services/operationsSnapshotCache";
import { flightMovementLabel, formatRosterInstant, rosterCoverageLabel, rosterSourceNotice } from "@/services/rosterPresentation";
import { useRosterRefreshRevision } from "@/services/sharedRosterSync";
import { amsterdamIsoDate } from "@/services/decisionSchedule";
import { loadScheduleCache, saveScheduleCache } from "@/services/scheduleCache";
import { useIsFocused } from "@react-navigation/native";
import { router } from "expo-router";
import {
  Activity,
  AlertCircle,
  Building,
  ChevronRight,
  CheckCircle,
  Clock,
  FileUp,
  Home as HomeIcon,
  MapPin,
  Navigation,
  ParkingCircle,
  Plane,
  RefreshCw,
  WifiOff,
  X,
  Zap,
} from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { CachedSchedule } from "@/services/scheduleCache";
import type { NextSevenDaysSchedule } from "@/services/backendApi";

type ScheduleSource = "backend" | "cache" | "empty";

type FlightSelection = {
  day: ScheduleDay;
  flight: ScheduleFlight;
  focusTurnaround?: boolean;
};

type OperationState = {
  data: FlightOperationsResponse | null;
  loading: boolean;
  error: string | null;
};

type DecisionSummary = {
  day: ScheduleDay;
  decision: StayVsHomeDecision | null;
  error: string | null;
  loading: boolean;
};

type DecisionSelection = {
  day: ScheduleDay;
  decision: StayVsHomeDecision;
};

export default function TodayScreen() {
  const rosterRevision = useRosterRefreshRevision();
  const focused = useIsFocused();
  const [today, setToday] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<NextSevenDaysSchedule | null>(null);
  const [cachedSchedule, setCachedSchedule] = useState<CachedSchedule | null>(null);
  const [source, setSource] = useState<ScheduleSource>("empty");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [operationStates, setOperationStates] = useState<Record<number, OperationState>>({});
  const [operationSnapshots, setOperationSnapshots] = useState<Record<number, CachedOperationSnapshot>>({});
  const [selectedFlight, setSelectedFlight] = useState<FlightSelection | null>(null);
  const [decisionSummaries, setDecisionSummaries] = useState<Record<string, DecisionSummary>>({});
  const [selectedDecision, setSelectedDecision] = useState<DecisionSelection | null>(null);

  const clearDecisionSummaries = useCallback(() => {
    setDecisionSummaries({});
  }, []);

  const loadDecisionSummaries = useCallback(async (
    nextSchedule: NextSevenDaysSchedule, isCurrent: () => boolean
  ) => {
    const decisionDays = homeBaseDecisionCandidateDays(nextSchedule.days);
    if (decisionDays.length === 0) {
      clearDecisionSummaries();
      return;
    }

    setDecisionSummaries(
      Object.fromEntries(
        decisionDays.map((day) => [
          day.date,
          { day, decision: null, error: null, loading: true },
        ])
      )
    );

    const entries = await Promise.all(
      decisionDays.map(async (day) => {
        try {
          const decision = await fetchStayVsHomeDecision(day.date);
          return [day.date, { day, decision, error: null, loading: false }] as const;
        } catch (error) {
          return [
            day.date,
            {
              day,
              decision: null,
              error: error instanceof Error ? error.message : "Decision unavailable",
              loading: false,
            },
          ] as const;
        }
      })
    );

    if (isCurrent()) setDecisionSummaries(Object.fromEntries(entries));
  }, [clearDecisionSummaries]);

  const latestLoad = useRef(0);
  const pendingOps = useRef(new Set<number>());
  const lastOpsFetch = useRef(new Map<number, number>());
  const loadSchedule = useCallback(async (asRefresh = false) => {
    const requestId = ++latestLoad.current;
    setToday(amsterdamIsoDate());
    if (asRefresh) {
      setRefreshing(true);
    }

    try {
      const cache = await loadScheduleCache();
      if (requestId !== latestLoad.current) return;
      if (cache && requestId === 1) {
        setSchedule(cache.schedule);
        setSource("cache");
        setCachedSchedule(cache);
        setLoading(false);
      }
    } catch {
      // The schedule can still be fetched when local storage is unavailable.
    }

    try {
      const response = await fetchNextSevenDaysSchedule();
      if (requestId !== latestLoad.current) return;
      lastOpsFetch.current.clear();
      setOperationStates({});
      setSchedule(response);
      setSelectedFlight(selected => {
        if (!selected) return null;
        const day = response.days.find(item => item.date === selected.day.date);
        const flight = day?.flights.find(item => item.flight_leg_id === selected.flight.flight_leg_id &&
          item.sequence === selected.flight.sequence && item.flight_number === selected.flight.flight_number);
        return day && flight ? { ...selected, day, flight } : null;
      });
      setSource(response.status === "empty" ? "empty" : "backend");
      setErrorMessage(null);
      const snapshots = await scheduleSnapshots(response);
      if (requestId !== latestLoad.current) return;
      setOperationSnapshots(snapshots);
      if (response.status !== "empty") {
        const saved = await saveScheduleCache(response);
        if (requestId !== latestLoad.current) return;
        setCachedSchedule(saved);
        void loadDecisionSummaries(response, () => requestId === latestLoad.current);
      } else {
        clearDecisionSummaries();
      }
    } catch (error) {
      const cache = await loadScheduleCache().catch(() => null);
      if (requestId !== latestLoad.current) return;
      setOperationStates({});
      if (cache) {
        setCachedSchedule(cache);
        setSchedule(cache.schedule);
        setSource("cache");
        setErrorMessage("Backend unavailable");
        const snapshots = await scheduleSnapshots(cache.schedule);
        if (requestId !== latestLoad.current) return;
        setOperationSnapshots(snapshots);
        clearDecisionSummaries();
      } else {
        setSchedule(null);
        setSource("empty");
        setErrorMessage(error instanceof Error ? error.message : "Schedule unavailable");
        setOperationSnapshots({});
        clearDecisionSummaries();
      }
    } finally {
      if (requestId === latestLoad.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, [clearDecisionSummaries, loadDecisionSummaries]);

  const loadOperations = useCallback(
    async (flightLegId: number | undefined, force = false) => {
      if (!flightLegId) {
        return;
      }

      if (pendingOps.current.has(flightLegId) ||
          (!force && Date.now() - (lastOpsFetch.current.get(flightLegId) ?? 0) < 55_000)) {
        return;
      }
      const requestId = latestLoad.current;
      pendingOps.current.add(flightLegId);
      lastOpsFetch.current.set(flightLegId, Date.now());

      setOperationStates((current) => ({
        ...current,
        [flightLegId]: {
          data: current[flightLegId]?.data ?? null,
          loading: true,
          error: null,
        },
      }));

      try {
        const operations = await fetchFlightOperations(flightLegId);
        if (requestId !== latestLoad.current) return;
        const snapshot = await saveOperationSnapshot(operations).catch(() => null);
        if (requestId !== latestLoad.current) return;
        setOperationStates((current) => ({
          ...current,
          [flightLegId]: {
            data: operations,
            loading: false,
            error: null,
          },
        }));
        if (snapshot) {
          setOperationSnapshots((current) => ({
            ...current,
            [flightLegId]: snapshot,
          }));
        }
      } catch (error) {
        if (requestId !== latestLoad.current) return;
        setOperationStates((current) => ({
          ...current,
          [flightLegId]: {
            data: null,
            loading: false,
            error: error instanceof Error ? error.message : "Operations unavailable",
          },
        }));
      } finally {
        pendingOps.current.delete(flightLegId);
      }
    },
    []
  );

  useEffect(() => {
    if (focused) {
      void loadSchedule();
    }
  }, [focused, loadSchedule, rosterRevision]);

  const [opsClock, setOpsClock] = useState(Date.now);
  useEffect(() => {
    if (!focused || source !== "backend") return;
    const tick = () => { if (AppState.currentState !== "background" && AppState.currentState !== "inactive") setOpsClock(Date.now()); };
    tick();
    const timer = setInterval(tick, 60_000);
    const subscription = AppState.addEventListener("change", (state) => { if (state === "active") tick(); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [focused, source]);
  const nextOperationalFlight = useMemo(
    () => (focused && schedule && source === "backend" ? findNextOperationalFlight(schedule.days, opsClock) : null),
    [schedule, focused, source, opsClock]
  );
  useEffect(() => {
    setOperationStates(states => {
      const expired = Object.entries(states).filter(([, state]) => {
        const departure = state.data?.scheduled.departure_at;
        return state.data?.live && departure && Date.parse(departure) < opsClock;
      });
      if (!expired.length) return states;
      const revised = { ...states };
      for (const [id] of expired) delete revised[Number(id)];
      return revised;
    });
  }, [opsClock]);

  useEffect(() => {
    if (nextOperationalFlight?.flight.flight_leg_id) {
      loadOperations(nextOperationalFlight.flight.flight_leg_id);
    }
  }, [loadOperations, nextOperationalFlight, opsClock]);

  const handleFlightPress = useCallback(
    (day: ScheduleDay, flight: ScheduleFlight, focusTurnaround = false) => {
      setSelectedFlight({ day, flight, focusTurnaround });
      if (source === "backend") {
        loadOperations(flight.flight_leg_id);
      }
    },
    [loadOperations, source]
  );

  const handleDecisionPress = useCallback((summary: DecisionSummary) => {
    if (summary.decision) {
      setSelectedDecision({ day: summary.day, decision: summary.decision });
    }
  }, []);

  const cachedAtText = cachedSchedule
    ? new Date(cachedSchedule.cachedAt).toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : null;

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadSchedule(true)} />
        }
      >
        <View style={styles.header}>
          <Text style={styles.title}>Today</Text>
          {today && <Text style={styles.date}>{formatLongDate(new Date(`${today}T12:00:00`))}</Text>}
        </View>

        {source === "cache" && (
          <View style={styles.banner}>
            <WifiOff color={Colors.light.warning} size={18} />
            <Text style={styles.bannerText}>
              Cached schedule{cachedAtText ? ` from ${cachedAtText}` : ""}
            </Text>
          </View>
        )}

        {errorMessage && source !== "cache" && (
          <View style={styles.banner}>
            <AlertCircle color={Colors.light.danger} size={18} />
            <Text style={styles.bannerText}>{errorMessage}</Text>
          </View>
        )}

        {rosterSourceNotice(schedule?.roster_source) && (
          <View style={styles.banner}>
            <AlertCircle color={Colors.light.warning} size={18} />
            <Text style={styles.bannerText}>{rosterSourceNotice(schedule?.roster_source)}</Text>
          </View>
        )}

        {loading ? (
          <View style={styles.statePanel}>
            <RefreshCw color={Colors.light.tint} size={22} />
            <Text style={styles.stateTitle}>Loading schedule</Text>
          </View>
        ) : !schedule || (schedule.status === "empty" && schedule.roster_source?.mode !== "shared") ? (
          <View style={styles.statePanel}>
            <FileUp color={Colors.light.tint} size={24} />
            <Text style={styles.stateTitle}>No roster imported</Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.navigate("/settings" as never)}
              style={styles.primaryButton}
            >
              <FileUp color="#fff" size={18} />
              <Text style={styles.primaryButtonText}>Open Settings</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Next 7 Days</Text>
                <Text style={styles.sectionMeta}>
                  {schedule.start_date} to {schedule.end_date}
                  {schedule.roster_source?.mode === "shared" ? " · UTC" : ""}
                </Text>
              </View>

              {schedule.days.map((day) => (
                <ScheduleDayCard
                  key={day.date}
                  day={day}
                  highlightedFlightLegId={nextOperationalFlight?.flight.flight_leg_id ?? null}
                  operationSnapshots={operationSnapshots}
                  operationStates={operationStates}
                  decisionSummary={source === "backend" ? decisionSummaries[day.date] ?? null : null}
                  onFlightPress={handleFlightPress}
                  onDecisionPress={handleDecisionPress}
                />
              ))}
            </View>
          </>
        )}
      </ScrollView>

      <FlightDetailModal
        key={selectedFlight ? `${selectedFlight.day.date}-${selectedFlight.flight.sequence}` : "closed"}
        brief={selectedFlight && briefFor(selectedFlight.day, selectedFlight.flight, operationStates, operationSnapshots, source === "cache")}
        canLoadOperations={source === "backend"}
        operationState={
          selectedFlight?.flight.flight_leg_id
            ? operationStates[selectedFlight.flight.flight_leg_id]
            : undefined
        }
        operationSnapshot={
          selectedFlight?.flight.flight_leg_id
            ? operationSnapshots[selectedFlight.flight.flight_leg_id]
            : undefined
        }
        onClose={() => setSelectedFlight(null)}
        onRefresh={() => loadOperations(selectedFlight?.flight.flight_leg_id, true)}
        selection={selectedFlight}
        visible={selectedFlight !== null}
      />
      <DecisionDetailModal
        onClose={() => setSelectedDecision(null)}
        selection={selectedDecision}
        visible={selectedDecision !== null}
      />
    </SafeAreaView>
  );
}

function DecisionSummaryBadge({ decision }: { decision: StayVsHomeDecision }) {
  if (decision.state === "overridden") {
    return (
      <View style={styles.decisionSummaryBadgeConfirmed}>
        <Text style={styles.decisionSummaryBadgeConfirmedText}>Overridden</Text>
      </View>
    );
  }

  if (decision.state === "needs_review" || decision.recommendation === "needs_review") {
    return (
      <View style={styles.decisionSummaryBadgeReview}>
        <Text style={styles.decisionSummaryBadgeReviewText}>Review</Text>
      </View>
    );
  }

  return (
    <View style={styles.decisionSummaryBadge}>
      <Text style={styles.decisionSummaryBadgeText}>Recommended</Text>
    </View>
  );
}

function ScheduleDayCard({
  day,
  decisionSummary,
  highlightedFlightLegId,
  operationSnapshots,
  operationStates,
  onDecisionPress,
  onFlightPress,
}: {
  day: ScheduleDay;
  decisionSummary: DecisionSummary | null;
  highlightedFlightLegId: number | null;
  operationSnapshots: Record<number, CachedOperationSnapshot>;
  operationStates: Record<number, OperationState>;
  onDecisionPress: (summary: DecisionSummary) => void;
  onFlightPress: (day: ScheduleDay, flight: ScheduleFlight, focusTurnaround?: boolean) => void;
}) {
  const dayModel = buildScheduleDayCardModel(day);
  const coverage = rosterCoverageLabel(day);
  const dutyStarts = day.duties && day.duties.length > 1
    ? new Map(day.duties.map((duty) => [duty.flight_sequences[0], duty]))
    : null;

  return (
    <View style={[styles.dayCard, dayModel.isCompressedOffDay && styles.offDayCard]}>
      <View style={styles.dayHeader}>
        <View>
          <Text style={styles.dayDate}>
            {day.weekday} {formatShortDate(day.date)}
          </Text>
          <Text style={styles.dayKind}>{dayModel.kindLabel}</Text>
        </View>
        {day.duty?.start && day.duty?.end && (
          <View style={styles.timePill}>
            <Clock color={Colors.light.secondary} size={14} />
            <Text style={styles.timePillText}>{dayModel.dutyWindowLabel}</Text>
          </View>
        )}
      </View>

      {dayModel.isMissingRoster ? (
        <Text style={styles.mutedText}>No roster data for this date</Text>
      ) : dayModel.isCompressedOffDay ? (
        <Text style={styles.mutedText}>Off</Text>
      ) : (
        <>
          {dayModel.isFlightDuty && day.flights.length > 0 ? (
            <View style={styles.flightList}>
              {day.flights.map((flight) => {
                const flightLegId = flight.flight_leg_id;
                const operationState = flightLegId ? operationStates[flightLegId] : undefined;
                const annotation = getOperationAnnotation(
                  operationState?.data ?? null,
                  flightLegId ? operationSnapshots[flightLegId] ?? null : null
                );
                const showOperations =
                  flightLegId === highlightedFlightLegId ||
                  annotation !== null ||
                  Boolean(operationState?.loading);

                const duty = dutyStarts?.get(flight.sequence);
                const movement = flightMovementLabel(flight);
                const brief = briefFor(day, flight, operationStates, operationSnapshots, false);
                return (
                <React.Fragment key={`${day.date}-${flight.sequence}-${flight.flight_number}`}>
                {duty && (
                  <Text style={styles.mutedText}>
                    Duty {duty.sequence} · {formatRosterInstant(duty.start_at_utc, day.date)}
                  </Text>
                )}
                {brief && <TurnaroundReference brief={brief} onPress={() => onFlightPress(day, flight, true)} />}
                <TouchableOpacity
                  accessibilityRole="button"
                  onPress={() => onFlightPress(day, flight)}
                  style={[styles.flightRow, flightLegId === highlightedFlightLegId && { borderColor: Colors.light.tint }]}
                >
                  <Plane color={Colors.light.tint} size={16} />
                  <View style={styles.flightMain}>
                    <Text style={styles.flightTitle}>
                      {flight.flight_number}{movement ? ` · ${movement}` : ""}
                    </Text>
                    <Text style={styles.flightRoute}>
                      {flight.dep_airport} {formatRosterTime(flight.scheduled_departure_time)} →{" "}
                      {flight.arr_airport} {formatRosterTime(flight.scheduled_arrival_time)}
                    </Text>
                    {showOperations && (
                      <OperationsChips
                        plannedType={flight.aircraft_code}
                        annotation={annotation}
                        loading={operationState?.loading ?? false}
                      />
                    )}
                  </View>
                  {flight.aircraft_code && (
                    <Text style={styles.aircraftCode}>{flight.aircraft_code}</Text>
                  )}
                </TouchableOpacity>
                </React.Fragment>
              );
              })}
            </View>
          ) : (
            <Text style={styles.mutedText}>{day.duty?.type ?? "Other duty"}</Text>
          )}

          {day.duty?.overnight_station && (
            <Text style={styles.stationText}>Overnight {day.duty.overnight_station}</Text>
          )}

          {decisionSummary && (
            <DecisionReference summary={decisionSummary} onPress={onDecisionPress} />
          )}
        </>
      )}

      {day.warnings.length > 0 && (
        <View style={styles.warningRow}>
          <AlertCircle color={Colors.light.warning} size={15} />
          <Text style={styles.warningText}>
            {coverage || `${day.warnings.length} warning${day.warnings.length === 1 ? "" : "s"}`}
          </Text>
        </View>
      )}
    </View>
  );
}

function DecisionReference({
  onPress,
  summary,
}: {
  onPress: (summary: DecisionSummary) => void;
  summary: DecisionSummary;
}) {
  if (summary.loading) {
    return (
      <View style={styles.decisionReference}>
        <ActivityIndicator color={Colors.light.warning} size="small" />
        <Text style={styles.decisionReferenceText}>Checking decision</Text>
      </View>
    );
  }

  if (summary.error || !summary.decision) {
    return (
      <View style={[styles.decisionReference, styles.decisionReferenceAttention]}>
        <AlertCircle color={Colors.light.warning} size={15} />
        <Text style={[styles.decisionReferenceText, styles.decisionReferenceTextAttention]}>
          Decision unavailable
        </Text>
      </View>
    );
  }

  const needsAttention = decisionNeedsAttention(summary.decision);
  const Icon = needsAttention ? AlertCircle : CheckCircle;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      onPress={() => onPress(summary)}
      style={[
        styles.decisionReference,
        needsAttention ? styles.decisionReferenceAttention : styles.decisionReferenceConfirmed,
      ]}
    >
      <Icon color={needsAttention ? Colors.light.warning : Colors.light.success} size={15} />
      <View style={styles.decisionReferenceMain}>
        <Text
          style={[
            styles.decisionReferenceText,
            needsAttention ? styles.decisionReferenceTextAttention : styles.decisionReferenceTextConfirmed,
          ]}
        >
          {needsAttention ? "Decision needed" : "Decision confirmed"}
        </Text>
        <Text style={styles.decisionReferenceMeta}>{recommendationLabel(summary.decision)}</Text>
      </View>
      <ChevronRight color={needsAttention ? Colors.light.warning : Colors.light.success} size={16} />
    </TouchableOpacity>
  );
}

function OperationsChips({
  annotation,
  plannedType,
  loading,
}: {
  annotation: OperationAnnotation | null;
  plannedType: string | null;
  loading: boolean;
}) {
  const isLastKnown = annotation?.source === "last_known";
  const stand = standChip(annotation?.parking_position, annotation?.crew_transport);
  const aircraft = annotation && aircraftChip(annotation.aircraft_registration, annotation.aircraft_type, plannedType);
  const chips = [
    isLastKnown ? { label: "Last known", tone: "muted" } : null,
    stand ? { label: stand, tone: "neutral" } : null,
    aircraft ? { label: aircraft, tone: "neutral" } : null,
    annotation?.tobt ? { label: `TOBT ${formatOpsTime(annotation.tobt)}`, tone: "purple" } : null,
    annotation?.tsat ? { label: `TSAT ${formatOpsTime(annotation.tsat)}`, tone: "purple" } : null,
    annotation?.ctot ? { label: `CTOT ${formatOpsTime(annotation.ctot)}`, tone: "purple" } : null,
    typeof annotation?.departure_delay_minutes === "number" && annotation.departure_delay_minutes !== 0
      ? { label: `Dep ${formatSignedMinutes(annotation.departure_delay_minutes)}`, tone: "warning" }
      : null,
    typeof annotation?.arrival_delay_minutes === "number" && annotation.arrival_delay_minutes !== 0
      ? { label: `Arr ${formatSignedMinutes(annotation.arrival_delay_minutes)}`, tone: "warning" }
      : null,
  ].filter((chip): chip is { label: string; tone: string } => Boolean(chip));

  if (loading && !chips.length) {
    return (
      <View style={styles.opsChipRow}>
        <View style={styles.opsChip}>
          <ActivityIndicator color={Colors.light.tint} size="small" />
          <Text style={styles.opsChipText}>Ops</Text>
        </View>
      </View>
    );
  }

  if (chips.length === 0) {
    return null;
  }

  return (
    <View style={styles.opsChipRow}>
      {chips.map((chip) => (
        <View
          key={chip.label}
          style={[
            styles.opsChip,
            chip.tone === "muted" && styles.opsChipMuted,
            chip.tone === "purple" && styles.opsChipPurple,
            chip.tone === "warning" && styles.opsChipWarning,
          ]}
        >
          <Text
            style={[
              styles.opsChipText,
              chip.tone === "muted" && styles.opsChipTextMuted,
              chip.tone === "purple" && styles.opsChipTextPurple,
              chip.tone === "warning" && styles.opsChipTextWarning,
            ]}
          >
            {chip.label}
          </Text>
        </View>
      ))}
    </View>
  );
}

function DecisionDetailModal({
  onClose,
  selection,
  visible,
}: {
  onClose: () => void;
  selection: DecisionSelection | null;
  visible: boolean;
}) {
  const decision = selection?.decision ?? null;
  const day = selection?.day ?? null;

  if (!decision || !day) {
    return (
      <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible={visible}>
        <SafeAreaView style={styles.modalContainer} />
      </Modal>
    );
  }

  const needsAttention = decisionNeedsAttention(decision);
  const isNeedsReview = decision.state === "needs_review" || decision.recommendation === "needs_review";
  const Icon = isNeedsReview ? AlertCircle : decisionIcon(decision.recommendation);
  const reasoning = decisionReasoningItems(decision);

  return (
    <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible={visible}>
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <View style={styles.modalTitleGroup}>
            <Text style={styles.modalTitle}>Stay vs Home</Text>
            <Text style={styles.modalSubtitle}>
              {formatDisplayDate(day.date)}
              {day.duty?.start ? ` from ${formatRosterTime(day.duty.start)}` : ""}
            </Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close decision details" onPress={onClose} style={styles.iconButton}>
            <X color={Colors.light.text} size={22} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalContent}>
          <View style={styles.detailSection}>
            <View style={styles.decisionDetailHeader}>
              <Icon
                color={isNeedsReview ? Colors.light.warning : decisionColor(decision.recommendation)}
                size={24}
              />
              <View style={styles.decisionDetailTitleGroup}>
                <Text
                  style={[
                    styles.decisionDetailTitle,
                    { color: isNeedsReview ? Colors.light.warning : decisionColor(decision.recommendation) },
                  ]}
                >
                  {recommendationLabel(decision)}
                </Text>
                <Text style={styles.detailMuted}>
                  {needsAttention ? "Decision still needs attention" : "Manual choice confirmed"}
                </Text>
              </View>
              <DecisionSummaryBadge decision={decision} />
            </View>
          </View>

          <View style={styles.detailSection}>
            <Text style={styles.detailSectionTitle}>Duty Context</Text>
            <DetailRow icon={Plane} label="Arrival station" value={arrivalStationForDay(day) ?? "Unknown"} />
            {day.duty?.overnight_station && (
              <DetailRow icon={MapPin} label="Overnight" value={day.duty.overnight_station} />
            )}
            {day.duty?.end && (
              <DetailRow icon={Clock} label="Duty end" value={formatRosterTime(day.duty.end)} />
            )}
          </View>

          {decision.manual_override && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Your Choice</Text>
              <DetailRow
                icon={CheckCircle}
                label="Manual choice"
                value={choiceLabel(decision.manual_override.choice)}
              />
              {decision.manual_override.status === "needs_review" && (
                <Text style={styles.detailMuted}>This choice needs review after a roster change.</Text>
              )}
            </View>
          )}

          <View style={styles.detailSection}>
            <Text style={styles.detailSectionTitle}>Reasoning</Text>
            {reasoning.map((item) => (
              <Text key={item} style={styles.decisionDetailReason}>
                {item}
              </Text>
            ))}
          </View>

          <AiAdvisorPanel decision={decision} />

          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => {
              onClose();
              router.navigate("/decisions" as never);
            }}
            style={styles.openDecisionsButton}
          >
            <Text style={styles.openDecisionsButtonText}>Open Decisions</Text>
            <ChevronRight color="#fff" size={18} />
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function FlightDetailModal({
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
  const flight = selection?.flight ?? null;
  const day = selection?.day ?? null;
  const operations = operationState?.data ?? null;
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
                  onPress={onRefresh}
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
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

function DetailRow({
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

function briefFor(day: ScheduleDay, flight: ScheduleFlight, states: Record<number, OperationState>,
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

const formatLongDate = (date: Date) =>
  date.toLocaleDateString([], {
    weekday: "long",
    month: "long",
    day: "numeric",
  });

const formatShortDate = (isoDate: string) =>
  new Date(`${isoDate}T00:00:00`).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });

const decisionIcon = (choice: StayVsHomeDecision["recommendation"]) => {
  if (choice === "go_home") {
    return HomeIcon;
  }
  return Building;
};

const decisionColor = (choice: StayVsHomeDecision["recommendation"]) =>
  choice === "go_home" ? Colors.light.success : Colors.light.tint;

const findNextOperationalFlight = (days: ScheduleDay[], now: number): FlightSelection | null => {
  const candidates = days
    .flatMap((day) =>
      day.flights.map((flight) => ({
        day,
        flight,
        departureAt: flight.operations_departure_at || flight.departure_at_utc
          ? new Date((flight.operations_departure_at || flight.departure_at_utc)!)
          : scheduledDepartureAt(day.date, flight.scheduled_departure_time),
      }))
    )
    .filter((candidate) => {
      if (!candidate.flight.flight_leg_id || !candidate.departureAt) {
        return false;
      }
      const minutesUntilDeparture = (candidate.departureAt.getTime() - now) / 60000;
      return minutesUntilDeparture >= 0 && minutesUntilDeparture <= 90;
    })
    .sort((left, right) => {
      if (!left.departureAt || !right.departureAt) {
        return 0;
      }
      return left.departureAt.getTime() - right.departureAt.getTime();
    });

  return candidates.length > 0 ? { day: candidates[0].day, flight: candidates[0].flight } : null;
};

const scheduledDepartureAt = (isoDate: string, hhmm: string | null | undefined) => {
  if (!hhmm || !/^\d{4}$/.test(hhmm)) {
    return null;
  }
  const hours = Number(hhmm.slice(0, 2));
  const minutes = Number(hhmm.slice(2));
  const departure = new Date(`${isoDate}T00:00:00`);
  departure.setHours(hours, minutes, 0, 0);
  return departure;
};

const formatOpsTime = (value: string | null | undefined) => {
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

async function scheduleSnapshots(schedule: NextSevenDaysSchedule) {
  const saved = await loadOperationSnapshots();
  const matches: Record<number, CachedOperationSnapshot> = {};
  for (const day of schedule.days) {
    for (const flight of day.flights) {
      const id = flight.flight_leg_id;
      if (id && saved[id] && snapshotMatchesFlight(saved[id], flight, day.date)) matches[id] = saved[id];
    }
  }
  return matches;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  content: {
    paddingBottom: 32,
  },
  header: {
    padding: 20,
    paddingBottom: 10,
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    color: Colors.light.text,
    marginBottom: 4,
  },
  date: {
    fontSize: 16,
    color: Colors.light.secondary,
  },
  banner: {
    alignItems: "center",
    backgroundColor: `${Colors.light.warning}14`,
    borderColor: `${Colors.light.warning}50`,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginHorizontal: 20,
    marginTop: 8,
    padding: 12,
  },
  bannerText: {
    color: Colors.light.text,
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
  },
  statePanel: {
    alignItems: "center",
    backgroundColor: Colors.light.card,
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    gap: 14,
    marginHorizontal: 20,
    marginTop: 18,
    padding: 24,
  },
  stateTitle: {
    color: Colors.light.text,
    fontSize: 18,
    fontWeight: "700",
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: Colors.light.tint,
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
  section: {
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  decisionReference: {
    alignItems: "center",
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    marginTop: 10,
    padding: 10,
  },
  decisionReferenceAttention: {
    backgroundColor: `${Colors.light.warning}12`,
    borderColor: `${Colors.light.warning}45`,
  },
  decisionReferenceConfirmed: {
    backgroundColor: `${Colors.light.success}10`,
    borderColor: `${Colors.light.success}35`,
  },
  decisionReferenceMain: {
    flex: 1,
  },
  decisionReferenceText: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "800",
  },
  decisionReferenceTextAttention: {
    color: Colors.light.warning,
  },
  decisionReferenceTextConfirmed: {
    color: Colors.light.success,
  },
  decisionReferenceMeta: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "700",
    marginTop: 2,
  },
  decisionSummaryBadge: {
    backgroundColor: `${Colors.light.tint}16`,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  decisionSummaryBadgeText: {
    color: Colors.light.tint,
    fontSize: 11,
    fontWeight: "800",
  },
  decisionSummaryBadgeConfirmed: {
    backgroundColor: `${Colors.light.success}18`,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  decisionSummaryBadgeConfirmedText: {
    color: Colors.light.success,
    fontSize: 11,
    fontWeight: "800",
  },
  decisionSummaryBadgeReview: {
    backgroundColor: `${Colors.light.warning}20`,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  decisionSummaryBadgeReviewText: {
    color: Colors.light.warning,
    fontSize: 11,
    fontWeight: "800",
  },
  sectionHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    color: Colors.light.text,
    fontSize: 20,
    fontWeight: "700",
  },
  sectionMeta: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "600",
    marginTop: 5,
  },
  dayCard: {
    backgroundColor: Colors.light.card,
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    marginBottom: 10,
    padding: 14,
  },
  offDayCard: {
    paddingVertical: 10,
  },
  dayHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    gap: 12,
  },
  dayDate: {
    color: Colors.light.text,
    fontSize: 17,
    fontWeight: "800",
  },
  dayKind: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 2,
  },
  timePill: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: Colors.light.border,
    borderRadius: 999,
    borderWidth: 1,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  timePillText: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "700",
  },
  mutedText: {
    color: Colors.light.secondary,
    fontSize: 14,
    fontWeight: "600",
    marginTop: 8,
  },
  stationText: {
    color: Colors.light.text,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 10,
  },
  flightList: {
    gap: 8,
    marginTop: 12,
  },
  flightRow: {
    alignItems: "center",
    backgroundColor: "#fff",
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 10,
  },
  flightMain: {
    flex: 1,
  },
  flightTitle: {
    color: Colors.light.text,
    fontSize: 15,
    fontWeight: "800",
  },
  flightRoute: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  aircraftCode: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "800",
  },
  opsChipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    marginTop: 8,
  },
  opsChip: {
    alignItems: "center",
    backgroundColor: `${Colors.light.tint}14`,
    borderRadius: 999,
    flexDirection: "row",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  opsChipMuted: {
    backgroundColor: `${Colors.light.secondary}16`,
  },
  opsChipPurple: {
    backgroundColor: "#5B4BAA18",
  },
  opsChipWarning: {
    backgroundColor: `${Colors.light.warning}20`,
  },
  opsChipText: {
    color: Colors.light.tint,
    fontSize: 11,
    fontWeight: "800",
  },
  opsChipTextMuted: {
    color: Colors.light.secondary,
  },
  opsChipTextPurple: {
    color: "#5B4BAA",
  },
  opsChipTextWarning: {
    color: Colors.light.warning,
  },
  warningRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
    marginTop: 10,
  },
  warningText: {
    color: Colors.light.warning,
    fontSize: 13,
    fontWeight: "700",
  },
  modalContainer: {
    backgroundColor: Colors.light.background,
    flex: 1,
  },
  modalHeader: {
    alignItems: "center",
    backgroundColor: Colors.light.card,
    borderBottomColor: Colors.light.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 16,
  },
  modalTitleGroup: {
    flex: 1,
  },
  modalTitle: {
    color: Colors.light.text,
    fontSize: 22,
    fontWeight: "800",
  },
  modalSubtitle: {
    color: Colors.light.secondary,
    fontSize: 14,
    fontWeight: "700",
    marginTop: 3,
  },
  iconButton: {
    alignItems: "center",
    borderRadius: 8,
    justifyContent: "center",
    minHeight: 40,
    minWidth: 40,
  },
  modalContent: {
    gap: 14,
    padding: 20,
    paddingBottom: 36,
  },
  detailSection: {
    backgroundColor: Colors.light.card,
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    padding: 14,
  },
  decisionDetailHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
  },
  decisionDetailTitleGroup: {
    flex: 1,
  },
  decisionDetailTitle: {
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 4,
  },
  decisionDetailReason: {
    color: Colors.light.secondary,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    marginBottom: 5,
  },
  openDecisionsButton: {
    alignItems: "center",
    backgroundColor: Colors.light.tint,
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 46,
  },
  openDecisionsButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
  detailSectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  detailSectionTitle: {
    color: Colors.light.text,
    fontSize: 17,
    fontWeight: "800",
    marginBottom: 10,
  },
  refreshButton: {
    alignItems: "center",
    borderRadius: 8,
    justifyContent: "center",
    minHeight: 36,
    minWidth: 36,
  },
  detailMuted: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  loadingRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  opsDetailList: {
    gap: 10,
  },
  detailRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
  },
  detailRowContent: {
    flex: 1,
  },
  detailLabel: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 2,
  },
  detailValue: {
    color: Colors.light.text,
    fontSize: 15,
    fontWeight: "700",
  },
  detailValueWarning: {
    color: Colors.light.warning,
  },
  detailValueMuted: {
    color: Colors.light.secondary,
  },
  superscript: {
    fontSize: 10,
    fontWeight: "800",
    lineHeight: 12,
  },
});
