import { briefFor, DetailRow, FlightDetailModal, formatShortDate, type FlightSelection, type OperationState } from "@/components/FlightDetailModal";
import { offDayText, styles } from "@/components/flightDashboardStyles";
import { readOperations } from "@/services/flightChangeMonitor";
import Colors from "@/constants/Colors";
import { AiAdvisorPanel } from "@/components/AiAdvisorPanel";
import { LayoverModal, LayoverReference } from "@/components/LayoverCard";
import { dashboardDutyDays, dashboardDutyTimeline, type OvernightStay } from "@/services/layoverPresentation";
import { TurnaroundReference } from "@/components/AmsTurnaround";
import { OutstationTurnaround } from "@/components/OutstationTurnaround";
import { RosterFlightRow } from "@/components/RosterFlightRow";
import { aircraftChips, departureTargetDelay } from "@/services/flightOperationsPresentation";
import { standChip } from "@/services/turnaroundPresentation";
import {
  fetchNextSevenDaysSchedule,
  fetchStayVsHomeDecision,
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
import { buildScheduleDayCardModel } from "@/services/schedulePresentation";
import {
  CachedOperationSnapshot,
  formatSignedMinutes,
  getOperationAnnotation,
  loadOperationSnapshots,
  OperationAnnotation,
  saveOperationSnapshot,
  snapshotMatchesFlight,
} from "@/services/operationsSnapshotCache";
import { rosterCoverageLabel, rosterSourceNotice } from "@/services/rosterPresentation";
import { useTimeDisplay } from "@/services/TimeDisplayProvider";
import { displayTime, dutyClock, providerClock, rosterClock } from "@/services/timeDisplay";
import { useRosterRefreshRevision } from "@/services/sharedRosterSync";
import { amsterdamIsoDate } from "@/services/decisionSchedule";
import { isOperationsDay, sameDayFlights } from "@/services/operationsDay";
import { loadScheduleCache, saveScheduleCache } from "@/services/scheduleCache";
import { syncRosterAgenda } from "@/services/syncRosterAgenda";
import { useBackendOnline } from "@/services/useBackendOnline";
import { checkSession } from "@/services/hostedSession";
import { useIsFocused } from "@react-navigation/native";
import { router } from "expo-router";
import {
  AlertCircle,
  Building,
  ChevronRight,
  CheckCircle,
  Clock,
  FileUp,
  Home as HomeIcon,
  MapPin,
  Plane,
  RefreshCw,
  WifiOff,
  X,
} from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  Modal,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import type { CachedSchedule } from "@/services/scheduleCache";
import type { NextSevenDaysSchedule } from "@/services/backendApi";

type ScheduleSource = "backend" | "cache" | "empty";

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
  const { mode } = useTimeDisplay();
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
  const [selectedLayover, setSelectedLayover] = useState<OvernightStay | null>(null);
  const [decisionSummaries, setDecisionSummaries] = useState<Record<string, DecisionSummary>>({});
  const [selectedDecision, setSelectedDecision] = useState<DecisionSelection | null>(null);

  const clearDecisionSummaries = useCallback(() => {
    setDecisionSummaries({});
  }, []);

  const loadDecisionSummaries = useCallback(async (
    nextSchedule: NextSevenDaysSchedule, isCurrent: () => boolean
  ) => {
    const decisionDays = homeBaseDecisionCandidateDays(dashboardDutyDays(nextSchedule.days));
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

  const online = useBackendOnline();
  const latestLoad = useRef(0);
  const pendingOps = useRef(new Set<number>());
  const lastOpsFetch = useRef(new Map<number, number>());
  const loadSchedule = useCallback(async () => {
    const requestId = ++latestLoad.current;
    const date = amsterdamIsoDate();
    setToday(date);
    try {
      const recent = await loadScheduleCache();
      const agenda = !online ? await loadScheduleCache("agenda") : null;
      const cache = agenda &&
        (!recent || agenda.cachedAt >= recent.cachedAt || recent.schedule.start_date < date) &&
        agenda.schedule.start_date <= date && agenda.schedule.end_date >= date ? agenda : recent;
      if (requestId !== latestLoad.current) return;
      if (cache && (requestId === 1 || !online)) {
        setSchedule({...cache.schedule, days:cache.schedule.days.filter(day => day.date >= date)});
        setSource("cache");
        setCachedSchedule(cache);
        setLoading(false);
      }
    } catch {
      // The schedule can still be fetched when local storage is unavailable.
    }

    if (!online) {
      setOperationStates({});
      setOperationSnapshots({});
      clearDecisionSummaries();
      setLoading(false);
      return;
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
      void syncRosterAgenda(response).catch(() => {});
      const snapshots = await scheduleSnapshots(response);
      if (requestId !== latestLoad.current) return;
      setOperationSnapshots(snapshots);
      const saved = await saveScheduleCache(response).catch(() => null);
      if (requestId !== latestLoad.current) return;
      setCachedSchedule(saved);
      if (response.status !== "empty") {
        void loadDecisionSummaries(response, () => requestId === latestLoad.current);
      } else {
        clearDecisionSummaries();
      }
      return response;
    } catch (error) {
      const cache = await loadScheduleCache().catch(() => null);
      if (requestId !== latestLoad.current) return;
      setOperationStates({});
      if (cache) {
        setCachedSchedule(cache);
        setSchedule({...cache.schedule, days:cache.schedule.days.filter(day => day.date >= date)});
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
      }
    }
  }, [clearDecisionSummaries, loadDecisionSummaries, online]);

  const loadOperations = useCallback(
    async (flightLegId: number | undefined, force = false) => {
      if (!flightLegId) {
        return;
      }

      if (!force && (pendingOps.current.has(flightLegId) ||
          Date.now() - (lastOpsFetch.current.get(flightLegId) ?? 0) < 55_000)) {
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
        const operations = await readOperations(flightLegId, !force);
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

  const refreshDashboard = useCallback(async () => {
    if (!online) {
      void checkSession();
      return;
    }
    setRefreshing(true);
    try {
      const response = await loadSchedule();
      if (response?.status === "ok") {
        await Promise.all(sameDayFlights(dashboardDutyDays(response.days), Date.now())
          .map(({ flight }) => loadOperations(flight.flight_leg_id, true)));
      }
    } finally {
      setRefreshing(false);
    }
  }, [loadSchedule, loadOperations, online]);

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
  const dutyDays = useMemo(() => dashboardDutyDays(schedule?.days ?? []), [schedule]);
  const nextOperationalFlight = useMemo(
    () => (focused && online && source === "backend" ? findNextOperationalFlight(dutyDays, opsClock) : null),
    [dutyDays, focused, online, source, opsClock]
  );
  useEffect(() => {
    const today = amsterdamIsoDate(new Date(opsClock));
    setOperationStates(states => {
      const expired = Object.entries(states).filter(([, state]) => {
        const departure = state.data?.scheduled.departure_at;
        return state.data?.live && departure && !isOperationsDay(departure, today);
      });
      if (!expired.length) return states;
      const revised = { ...states };
      for (const [id] of expired) delete revised[Number(id)];
      return revised;
    });
  }, [opsClock]);

  useEffect(() => {
    if (!refreshing && nextOperationalFlight?.flight.flight_leg_id) {
      loadOperations(nextOperationalFlight.flight.flight_leg_id);
    }
  }, [loadOperations, nextOperationalFlight, opsClock, refreshing]);

  const handleFlightPress = useCallback(
    (day: ScheduleDay, flight: ScheduleFlight, mode?: FlightSelection["mode"]) => {
      setSelectedFlight({ day, flight, mode });
      if (source === "backend") {
        loadOperations(flight.flight_leg_id, true);
      }
    },
    [loadOperations, source]
  );

  const handleDecisionPress = useCallback((summary: DecisionSummary) => {
    if (summary.decision) {
      setSelectedDecision({ day: summary.day, decision: summary.decision });
    }
  }, []);

  const cachedAtText = displayTime(cachedSchedule?.cachedAt, mode, { device: true, day: true });

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={refreshDashboard} />
        }
      >
        <View style={[styles.header, { flexDirection: "row", alignItems: "center", gap: 8 }]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Today</Text>
            {today && <Text style={styles.date}>{formatLongDate(new Date(`${today}T12:00:00`))}</Text>}
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Refresh dashboard" disabled={refreshing}
            style={styles.iconButton} onPress={refreshDashboard}>
            {refreshing ? <ActivityIndicator size="small" color={Colors.light.tint} />
              : <RefreshCw size={18} color={Colors.light.tint} />}
          </TouchableOpacity>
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
            <Text style={styles.stateTitle}>{online ? "No roster imported" : "No roster saved on this device"}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.navigate("/settings" as never)}
              style={styles.primaryButton}
            >
              <FileUp color="#fff" size={18} />
              <Text style={styles.primaryButtonText}>Open Settings</Text>
            </TouchableOpacity>
          </View>
        ) : dutyDays.length === 0 ? (
          <View style={styles.statePanel}>
            <Text style={styles.stateTitle}>No upcoming duties in the loaded schedule</Text>
          </View>
        ) : (
          <View style={styles.section}>
            {dashboardDutyTimeline(dutyDays).map(({ day, morningStay, eveningStay }) => (
              <React.Fragment key={day.date}>
                {morningStay && (
                  <LayoverReference plan={morningStay.plan} onPress={() => setSelectedLayover(morningStay)} />
                )}
                <ScheduleDayCard
                  day={day}
                  highlightedFlightLegId={nextOperationalFlight?.flight.flight_leg_id ?? null}
                  operationSnapshots={online ? operationSnapshots : {}}
                  operationStates={online ? operationStates : {}}
                  decisionSummary={online && source === "backend" ? decisionSummaries[day.date] ?? null : null}
                  onFlightPress={handleFlightPress}
                  onDecisionPress={handleDecisionPress}
                />
                {eveningStay && (
                  <LayoverReference plan={eveningStay.plan} onPress={() => setSelectedLayover(eveningStay)} />
                )}
              </React.Fragment>
            ))}
          </View>
        )}
      </ScrollView>

      <FlightDetailModal
        key={selectedFlight ? `${selectedFlight.day.date}-${selectedFlight.flight.sequence}` : "closed"}
        brief={selectedFlight && briefFor(selectedFlight.day, selectedFlight.flight, online ? operationStates : {}, online ? operationSnapshots : {}, !online || source === "cache")}
        canLoadOperations={online && source === "backend"}
        operationState={
          online && selectedFlight?.flight.flight_leg_id
            ? operationStates[selectedFlight.flight.flight_leg_id]
            : undefined
        }
        operationSnapshot={
          online && selectedFlight?.flight.flight_leg_id
            ? operationSnapshots[selectedFlight.flight.flight_leg_id]
            : undefined
        }
        onClose={() => setSelectedFlight(null)}
        onRefresh={() => loadOperations(selectedFlight?.flight.flight_leg_id, true)}
        selection={selectedFlight}
        visible={selectedFlight !== null}
      />
      {selectedLayover && <LayoverModal stay={selectedLayover} onClose={() => setSelectedLayover(null)} />}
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
  onFlightPress: (day: ScheduleDay, flight: ScheduleFlight, mode?: FlightSelection["mode"]) => void;
}) {
  const { mode } = useTimeDisplay();
  const dayModel = buildScheduleDayCardModel(day);
  const coverage = rosterCoverageLabel(day);
  const dutyStarts = day.duties && day.duties.length > 1
    ? new Map(day.duties.map((duty) => [duty.flight_sequences[0], duty]))
    : null;

  return (
    <View style={[styles.dayCard, dayModel.isCompressedOffDay && styles.offDayCard]}>
      <View style={styles.dayHeader}>
        <View style={{ flexShrink: 0 }}>
          <Text style={styles.dayDate}>
            {day.weekday} {formatShortDate(day.date)}
          </Text>
          <Text style={[styles.dayKind, dayModel.isCompressedOffDay && offDayText]}>{dayModel.kindLabel}</Text>
        </View>
        {day.duty?.start && day.duty?.end && (
          <View style={styles.timePill}>
            <Clock color={Colors.light.secondary} size={14} />
            <Text style={[styles.timePillText, dayModel.isCompressedOffDay && offDayText]}>
              {dutyClock(day, "start", mode)} – {dutyClock(day, "end", mode)}
            </Text>
          </View>
        )}
      </View>

      {dayModel.isMissingRoster ? (
        <Text style={styles.mutedText}>No roster data for this date</Text>
      ) : dayModel.isCompressedOffDay ? (
        <Text style={[styles.mutedText, offDayText]}>Off</Text>
      ) : (
        <>
          {dayModel.isFlightDuty && day.flights.length > 0 ? (
            <View style={styles.flightList}>
              {day.flights.map((flight, flightIndex) => {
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
                const brief = briefFor(day, flight, operationStates, operationSnapshots, false);
                return (
                <React.Fragment key={`${day.date}-${flight.sequence}-${flight.flight_number}`}>
                {duty && (
                  <Text style={styles.mutedText}>
                    Duty {duty.sequence} · {rosterClock(duty.start_at_utc, null, mode, day.station_timezones?.[duty.check_in_airport], day.date)}
                  </Text>
                )}
                {brief && <TurnaroundReference brief={brief} onPress={() => onFlightPress(day, flight, "turnaround")} />}
                <OutstationTurnaround day={day} flightIndex={flightIndex} />
                <RosterFlightRow flight={flight} rosterDate={day.date} stationTimezones={day.station_timezones}
                  onPress={() => onFlightPress(day, flight)}
                  highlighted={flightLegId === highlightedFlightLegId}>
                    {showOperations && (
                      <OperationsChips
                        day={day}
                        flight={flight}
                        scheduledDepartureAt={operationState?.data?.scheduled.departure_at}
                        annotation={annotation}
                        loading={operationState?.loading ?? false}
                      />
                    )}
                </RosterFlightRow>
                </React.Fragment>
              );
              })}
            </View>
          ) : (
            <Text style={styles.mutedText}>{dayModel.dutySubtitle}</Text>
          )}

          {!day.layover && !day.layover_continuation && day.duty?.overnight_station && (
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
  day,
  annotation,
  flight,
  scheduledDepartureAt,
  loading,
}: {
  day: ScheduleDay;
  annotation: OperationAnnotation | null;
  flight: ScheduleFlight;
  scheduledDepartureAt?: string | null;
  loading: boolean;
}) {
  const { mode } = useTimeDisplay();
  const isLastKnown = annotation?.source === "last_known";
  const stand = standChip(annotation?.parking_position, annotation?.crew_transport);
  const aircraft = annotation ? aircraftChips(annotation.aircraft_registration, annotation.aircraft_type, flight.aircraft_code) : [];
  const timing = [
    ["TOBT", annotation?.tobt?.trim()], ["TSAT", annotation?.tsat], ["CTOT", annotation?.ctot],
  ] as const;
  const chips = [
    isLastKnown ? { label: "Last known", tone: "muted" } : null,
    stand ? { label: stand, tone: annotation?.crew_transport === "walk" ? "warning" : "neutral" } : null,
    ...aircraft,
    ...timing.map(([target, time]) => time ? {
      label: `${target} ${providerClock(time, mode, day.station_timezones?.[flight.dep_airport], day.date)}`,
      tone: departureTargetDelay(target, time, flight, scheduledDepartureAt) ? "delayed" : "purple",
    } : null),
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
            chip.tone === "delayed" && styles.opsChipDelayed,
          ]}
        >
          <Text
            accessibilityLabel={chip.tone === "delayed" ? `${chip.label}, delayed` : undefined}
            style={[
              styles.opsChipText,
              chip.tone === "muted" && styles.opsChipTextMuted,
              chip.tone === "purple" && styles.opsChipTextPurple,
              chip.tone === "warning" && styles.opsChipTextWarning,
              chip.tone === "delayed" && styles.lateDelta,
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
  const { mode } = useTimeDisplay();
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
  const reasoning = decisionReasoningItems(decision, mode);

  return (
    <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible={visible}>
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <View style={styles.modalTitleGroup}>
            <Text style={styles.modalTitle}>Stay vs Home</Text>
            <Text style={styles.modalSubtitle}>
              {formatDisplayDate(day.date)}
              {day.duty?.start ? ` from ${dutyClock(day, "start", mode)}` : ""}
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
              <DetailRow icon={Clock} label="Duty end" value={dutyClock(day, "end", mode)} />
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

const formatLongDate = (date: Date) =>
  date.toLocaleDateString([], {
    weekday: "long",
    month: "long",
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
  return sameDayFlights(days, now)
    .filter(({ departureAt }) => departureAt >= now)
    .sort((left, right) => left.departureAt - right.departureAt)[0] ?? null;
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
