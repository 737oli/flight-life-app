import { SelectedFlightDetail as CalendarFlightDetail } from "@/components/SelectedFlightDetail";
import { briefFor, type FlightSelection } from "@/components/FlightDetailModal";
import { TurnaroundReference } from "@/components/AmsTurnaround";
import { OutstationTurnaround } from "@/components/OutstationTurnaround";
import { RosterFlightRow } from "@/components/RosterFlightRow";
import { LayoverModal, LayoverReference } from "@/components/LayoverCard";
import { overnightStayAfter, type OvernightStay } from "@/services/layoverPresentation";
import { offDaySurface, offDayText, styles as dashboard } from "@/components/flightDashboardStyles";
import { currentRosterRange } from "@/services/decisionSchedule";
import { groupDaysByWeek } from "@/services/calendarPresentation";
import { plannedDutyDurations } from "@/services/dutyDetailPresentation";
import { dutySubtitle, isDagjeOver, labelForScheduleKind } from "@/services/schedulePresentation";
import { rosterCoverageLabel, rosterSourceNotice } from "@/services/rosterPresentation";
import { useTimeDisplay } from "@/services/TimeDisplayProvider";
import { displayTime, dutyClock, rosterClock, timeModeLabel } from "@/services/timeDisplay";
import { useRosterRefreshRevision } from "@/services/sharedRosterSync";
import { loadScheduleCache } from "@/services/scheduleCache";
import { syncRosterAgenda } from "@/services/syncRosterAgenda";
import { useBackendOnline } from "@/services/useBackendOnline";
import Colors from "@/constants/Colors";
import {
  fetchNextSevenDaysSchedule,
  fetchRosterCycleWeeks,
  fetchStayVsHomeDecision,
  ScheduleDay,
  ScheduleFlight,
  ScheduleResponse,
  type RosterCycleWeeks,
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
import { useIsFocused } from "@react-navigation/native";
import { router } from "expo-router";
import {
  AlertCircle,
  Building,
  CalendarDays,
  CheckCircle,
  ChevronRight,
  Clock,
  FileUp,
  Home as HomeIcon,
  MapPin,
  Plane,
  X,
} from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

type AgendaLoadState = "loading" | "ready" | "empty" | "error";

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

export default function CalendarScreen() {
  const { mode } = useTimeDisplay();
  const rosterRevision = useRosterRefreshRevision();
  const focused = useIsFocused();
  const online = useBackendOnline();
  const [cachedAt, setCachedAt] = useState<string | null>(null);
  const [schedule, setSchedule] = useState<ScheduleResponse | null>(null);
  const [cycleWeeks, setCycleWeeks] = useState<RosterCycleWeeks>({});
  const [decisionSummaries, setDecisionSummaries] = useState<Record<string, DecisionSummary>>({});
  const [loadState, setLoadState] = useState<AgendaLoadState>("loading");
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedDay, setSelectedDay] = useState<ScheduleDay | null>(null);
  const [selectedFlight, setSelectedFlight] = useState<FlightSelection | null>(null);
  const [selectedLayover, setSelectedLayover] = useState<OvernightStay | null>(null);
  const [selectedDecision, setSelectedDecision] = useState<DecisionSelection | null>(null);

  const loadDecisionSummaries = useCallback(async (days: ScheduleDay[], isCurrent: () => boolean) => {
    const decisionDays = homeBaseDecisionCandidateDays(days);
    if (decisionDays.length === 0) {
      setDecisionSummaries({});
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
  }, []);

  const latestLoad = useRef(0);
  const loadAgenda = useCallback(async (asRefresh = false) => {
    const requestId = ++latestLoad.current;
    if (asRefresh) {
      setRefreshing(true);
    }
    try {
      const agenda = await loadScheduleCache("agenda");
      const saved = agenda ?? await loadScheduleCache();
      if (requestId !== latestLoad.current) return;
      if (saved) {
        setSchedule(saved.schedule);
        setCachedAt(saved.cachedAt);
        setLoadState(saved.schedule.status === "empty" ? "empty" : "ready");
      }
      if (!online) {
        setDecisionSummaries({});
        setSelectedDecision(null);
        if (!saved) {
          setLoadState("error");
          setErrorMessage("No roster saved on this device");
        }
        return;
      }
      const seedSchedule = await fetchNextSevenDaysSchedule();
      if (requestId !== latestLoad.current) return;
      const range = currentRosterRange(seedSchedule);
      const rangeSchedule = await syncRosterAgenda(seedSchedule);
      if (requestId !== latestLoad.current) return;
      setCachedAt(null);

      if (!range) {
        setSchedule(seedSchedule);
        setCycleWeeks({});
        setDecisionSummaries({});
        setLoadState("empty");
        setErrorMessage(null);
        return;
      }

      setSchedule(rangeSchedule);
      setCycleWeeks({});
      setLoadState("ready");
      setErrorMessage(null);
      void loadDecisionSummaries(rangeSchedule.days, () => requestId === latestLoad.current);
      void fetchRosterCycleWeeks(range).then(weeks => {
        if (requestId === latestLoad.current) setCycleWeeks(weeks);
      }).catch(() => { /* Cycle labels are optional. */ });
    } catch (error) {
      if (requestId !== latestLoad.current) return;
      setCycleWeeks({});
      setDecisionSummaries({});
      setLoadState(current => current === "ready" ? current : "error");
      setErrorMessage(error instanceof Error ? error.message : "Calendar unavailable");
    } finally {
      if (requestId === latestLoad.current) setRefreshing(false);
    }
  }, [loadDecisionSummaries, online]);

  useEffect(() => {
    if (focused) {
      void loadAgenda();
    }
  }, [focused, loadAgenda, rosterRevision]);

  const weekGroups = useMemo(() => groupDaysByWeek(schedule?.days ?? [], cycleWeeks), [schedule, cycleWeeks]);
  const subtitle = schedule && loadState === "ready"
    ? `${formatShortDate(schedule.start_date)} to ${formatShortDate(schedule.end_date)} · ${timeModeLabel(mode)}`
    : "Full imported roster period";

  const handleDecisionPress = useCallback((summary: DecisionSummary) => {
    if (summary.decision) {
      setSelectedDecision({ day: summary.day, decision: summary.decision });
    }
  }, []);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => loadAgenda(true)} />
        }
      >
        <View style={styles.header}>
          <Text style={styles.title}>Calendar</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>

        {cachedAt && <Text style={styles.warningText}>
          Cached roster · synced {displayTime(cachedAt, mode, { device: true, day: true })}
        </Text>}

        {rosterSourceNotice(schedule?.roster_source) && (
          <Text style={styles.warningText}>{rosterSourceNotice(schedule?.roster_source)}</Text>
        )}

        {loadState === "loading" ? (
          <StatePanel icon="loading" title="Loading roster agenda" />
        ) : loadState === "error" ? (
          <StatePanel
            detail={errorMessage ?? "Backend unavailable"}
            icon="error"
            title="Calendar unavailable"
          />
        ) : loadState === "empty" ? (
          <View style={styles.statePanel}>
            <FileUp color={Colors.light.tint} size={24} />
            <Text style={styles.stateTitle}>
              {schedule?.roster_source?.mode === "shared" ? "No published roster" : "No roster imported"}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => router.navigate("/settings" as never)}
              style={styles.primaryButton}
            >
              <FileUp color="#fff" size={18} />
              <Text style={styles.primaryButtonText}>Roster Settings</Text>
            </TouchableOpacity>
          </View>
        ) : (
          weekGroups.map((week) => (
            <View key={week.key} style={styles.weekSection}>
              <Text style={styles.weekTitle}>{week.label}</Text>
              {week.days.map((day) => {
                const stay = overnightStayAfter(day);
                return (
                  <React.Fragment key={day.date}>
                    <AgendaDayCard
                      day={day}
                      decisionSummary={online ? decisionSummaries[day.date] ?? null : null}
                      onDecisionPress={handleDecisionPress}
                      onPress={setSelectedDay}
                      onFlightPress={setSelectedFlight}
                    />
                    {stay && <LayoverReference plan={stay.plan} style={styles.overnightCard} onPress={() => setSelectedLayover(stay)} />}
                  </React.Fragment>
                );
              })}
            </View>
          ))
        )}
      </ScrollView>

      <DayDetailModal
        day={selectedDay}
        onClose={() => setSelectedDay(null)}
        visible={selectedDay !== null}
      />
      {selectedFlight && <CalendarFlightDetail {...selectedFlight} onClose={() => setSelectedFlight(null)} />}
      {selectedLayover && <LayoverModal stay={selectedLayover} onClose={() => setSelectedLayover(null)} />}
      <DecisionDetailModal
        onClose={() => setSelectedDecision(null)}
        selection={selectedDecision}
        visible={selectedDecision !== null}
      />
    </SafeAreaView>
  );
}

function AgendaDayCard({
  day,
  decisionSummary,
  onDecisionPress,
  onPress,
  onFlightPress,
}: {
  day: ScheduleDay;
  decisionSummary: DecisionSummary | null;
  onDecisionPress: (summary: DecisionSummary) => void;
  onPress: (day: ScheduleDay) => void;
  onFlightPress: (selection: FlightSelection) => void;
}) {
  const { mode } = useTimeDisplay();
  const isOffDay = day.kind === "off_day";
  const isMissing = day.kind === "missing_roster";
  const dagjeOver = isDagjeOver(day);
  const coverage = rosterCoverageLabel(day);

  return (
    <View style={[styles.dayCard, dagjeOver && styles.dagjeOverCard, isOffDay && styles.offDayCard, isMissing && styles.missingDayCard]}>
      <View style={styles.dayDateColumn}>
        <Text style={[styles.weekdayText, isOffDay && offDayText]}>{day.weekday}</Text>
        <Text style={styles.dayNumberText}>{day.date.slice(-2)}</Text>
      </View>

      <View style={styles.dayContent}>
        <TouchableOpacity accessibilityRole="button" activeOpacity={0.75}
          accessibilityLabel={`Open ${formatDisplayDate(day.date)} duty details`} onPress={() => onPress(day)}>
          <View style={styles.dayHeaderRow}>
            <View style={styles.dayTitleGroup}>
              <Text style={styles.dayTitle}>{labelForScheduleKind(day.kind)}</Text>
              {dagjeOver && <Text style={styles.dayMeta}>{dutySubtitle(day)}</Text>}
              {day.duty?.start && day.duty?.end && (
                <Text style={[styles.dayMeta, isOffDay && offDayText]}>
                  {dutyClock(day, "start", mode)} – {dutyClock(day, "end", mode)}
                </Text>
              )}
            </View>
            <ChevronRight color={Colors.light.secondary} size={18} />
          </View>
        </TouchableOpacity>

        {isMissing ? (
          <Text style={styles.mutedText}>No roster data for this date</Text>
        ) : isOffDay ? (
          <Text style={[styles.mutedText, offDayText]}>Off</Text>
        ) : day.flights.length > 0 ? (
          <View style={styles.flightList}>
            {day.flights.map((flight, flightIndex) => {
              const brief = briefFor(day, flight, {}, {}, false);
              return (
                <React.Fragment key={`${day.date}-${flight.sequence}-${flight.flight_number}`}>
                  {brief && <TurnaroundReference brief={brief} onPress={() => onFlightPress({ day, flight, mode: "turnaround" })} />}
                  <OutstationTurnaround day={day} flightIndex={flightIndex} />
                  <RosterFlightRow flight={flight} rosterDate={day.date} stationTimezones={day.station_timezones}
                    onPress={() => onFlightPress({ day, flight })} />
                </React.Fragment>
              );
            })}
          </View>
        ) : !dagjeOver ? (
          <Text style={styles.mutedText}>{dutySubtitle(day)}</Text>
        ) : null}

        {!day.layover && !day.layover_continuation && day.duty?.overnight_station && !isOffDay && (
          <Text style={dashboard.stationText}>Overnight {day.duty.overnight_station}</Text>
        )}

        {decisionSummary && (
          <DecisionMarker summary={decisionSummary} onPress={onDecisionPress} />
        )}

        {day.warnings.length > 0 && (
          <View style={styles.warningRow}>
            <AlertCircle color={Colors.light.warning} size={14} />
            <Text style={styles.warningText}>
              {coverage || `${day.warnings.length} warning${day.warnings.length === 1 ? "" : "s"}`}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

function DecisionMarker({
  onPress,
  summary,
}: {
  onPress: (summary: DecisionSummary) => void;
  summary: DecisionSummary;
}) {
  if (summary.loading) {
    return (
      <View style={[styles.decisionMarker, styles.decisionMarkerReview]}>
        <ActivityIndicator color={Colors.light.warning} size="small" />
        <Text style={[styles.decisionMarkerText, styles.decisionMarkerReviewText]}>Checking decision</Text>
      </View>
    );
  }

  if (summary.error || !summary.decision) {
    return (
      <View style={[styles.decisionMarker, styles.decisionMarkerReview]}>
        <AlertCircle color={Colors.light.warning} size={15} />
        <Text style={[styles.decisionMarkerText, styles.decisionMarkerReviewText]}>Decision unavailable</Text>
      </View>
    );
  }

  const needsAttention = decisionNeedsAttention(summary.decision);
  const Icon = needsAttention ? AlertCircle : CheckCircle;

  return (
    <TouchableOpacity
      accessibilityRole="button"
      activeOpacity={0.75}
      onPress={() => onPress(summary)}
      style={[
        styles.decisionMarker,
        needsAttention ? styles.decisionMarkerReview : styles.decisionMarkerConfirmed,
      ]}
    >
      <Icon color={needsAttention ? Colors.light.warning : Colors.light.success} size={15} />
      <Text
        style={[
          styles.decisionMarkerText,
          needsAttention ? styles.decisionMarkerReviewText : styles.decisionMarkerConfirmedText,
        ]}
      >
        {needsAttention ? "Decision needed" : "Decision confirmed"}
      </Text>
    </TouchableOpacity>
  );
}

function DayDetailModal({
  day,
  onClose,
  visible,
}: {
  day: ScheduleDay | null;
  onClose: () => void;
  visible: boolean;
}) {
  const { mode } = useTimeDisplay();
  const [flightSelection, setFlightSelection] = useState<FlightSelection | null>(null);
  const [activeStay, setActiveStay] = useState<OvernightStay | null>(null);
  if (day && visible && flightSelection) {
    return <CalendarFlightDetail {...flightSelection} onClose={() => setFlightSelection(null)} />;
  }
  if (day && visible && activeStay) {
    return <LayoverModal stay={activeStay} onClose={() => setActiveStay(null)} />;
  }
  if (!day) {
    return (
      <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible={visible}>
        <SafeAreaView style={styles.modalContainer} />
      </Modal>
    );
  }

  const duties = day.duties ?? [];
  const stay = overnightStayAfter(day);
  const atStation = (value: string, station: string | null) =>
    rosterClock(value, null, mode, station ? day.station_timezones?.[station] : null, day.date);
  const openLeg = (flight: ScheduleFlight) => {
    const brief = briefFor(day, flight, {}, {}, false);
    return (
      <React.Fragment key={flight.sequence}>
        {brief && <TurnaroundReference brief={brief}
          onPress={() => setFlightSelection({ day, flight, mode: "turnaround" })} />}
        <OutstationTurnaround day={day} flightIndex={day.flights.indexOf(flight)} />
        <RosterFlightRow flight={flight} rosterDate={day.date} stationTimezones={day.station_timezones}
          onPress={() => setFlightSelection({ day, flight })} />
      </React.Fragment>
    );
  };
  const unassignedFlights = day.flights.filter((flight) =>
    !duties.some((duty) => duty.flight_sequences.includes(flight.sequence)));

  return (
    <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible={visible}>
      <SafeAreaView style={styles.modalContainer}>
        <View style={styles.modalHeader}>
          <View style={styles.modalTitleGroup}>
            <Text style={styles.modalTitle}>{formatDisplayDate(day.date)}</Text>
            <Text style={styles.modalSubtitle}>{labelForScheduleKind(day.kind)} · {timeModeLabel(mode)}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close duty details"
            onPress={onClose} style={styles.iconButton}>
            <X color={Colors.light.text} size={22} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.modalContent}>
          {!duties.length && <View style={styles.detailSection}>
            <Text style={styles.detailSectionTitle}>Duty</Text>
            <DetailRow icon={CalendarDays} label="Type" value={day.duty ? dutySubtitle(day) : labelForScheduleKind(day.kind)} />
            {day.duty?.start && <DetailRow icon={Clock} label="Start" value={dutyClock(day, "start", mode)} />}
            {unassignedFlights.map(openLeg)}
            {day.duty?.end && (
              <DetailRow icon={Clock} label="End" value={dutyClock(day, "end", mode)} />
            )}
          </View>}

          {duties.map((duty) => (
            <View key={duty.sequence} style={styles.detailSection}>
              {duties.length > 1 && <Text style={styles.detailSectionTitle}>Duty {duty.sequence}</Text>}
              <DetailRow icon={Clock} label="Check-in"
                value={`${duty.check_in_airport} · ${atStation(duty.start_at_utc, duty.check_in_airport)}`} />
              {day.flights.filter((flight) => duty.flight_sequences.includes(flight.sequence)).map(openLeg)}
              {duty.end_at_utc && (
                <DetailRow icon={Clock} label="Check-out"
                  value={[duty.check_out_airport, atStation(duty.end_at_utc, duty.check_out_airport)]
                    .filter(Boolean).join(" · ")} />
              )}
            </View>
          ))}

          {duties.length > 0 && unassignedFlights.length > 0 && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Unassigned flights</Text>
              {unassignedFlights.map(openLeg)}
            </View>
          )}

          {!!day.activities?.length && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Activities</Text>
              {day.activities.map((activity, index) => (
                <Text key={`${activity.code}-${index}`} style={styles.detailMuted}>
                  {[activity.code, activity.description, activity.station,
                    activity.start_utc && atStation(activity.start_utc, activity.station),
                    activity.end_utc && atStation(activity.end_utc, activity.station)]
                    .filter(Boolean).join(" · ")}
                </Text>
              ))}
            </View>
          )}

          {stay && <LayoverReference plan={stay.plan} style={styles.overnightCard} onPress={() => setActiveStay(stay)} />}
          {!stay && !!day.hotel_stays?.length && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Hotels</Text>
              {day.hotel_stays.map((hotel, index) => (
                <Text key={`${hotel.hotel_ref}-${index}`} style={styles.detailMuted}>
                  {hotel.station} · {hotel.hotel_ref}
                </Text>
              ))}
            </View>
          )}
          {!stay && !day.hotel_stays?.length && day.hotel && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Hotel</Text>
              <Text style={styles.detailMuted}>{formatHotel(day.hotel)}</Text>
            </View>
          )}
          {!stay && !day.hotel_stays?.length && !day.hotel && day.duty?.overnight_station && (
            <DetailRow icon={MapPin} label="Overnight" value={day.duty.overnight_station} />
          )}
          {!stay && !!day.pickups?.length && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Pickups</Text>
              {day.pickups.map((pickup, index) => (
                <Text key={`${pickup.at_utc}-${index}`} style={styles.detailMuted}>
                  {displayTime(pickup.at_utc, mode, { rosterDate: day.date })}
                </Text>
              ))}
            </View>
          )}

          {day.kind === "flight_duty" && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Duty periods</Text>
              {!duties.length && <Text style={styles.detailMuted}>Planned duration unavailable</Text>}
              {duties.map((duty) => {
                const { fdp, dp } = plannedDutyDurations(duty);
                return (
                  <React.Fragment key={duty.sequence}>
                    {duties.length > 1 && <Text style={styles.detailMuted}>Duty {duty.sequence}</Text>}
                    <DetailRow icon={Clock} label="Planned FDP" value={fdp ?? "Unavailable"} />
                    <DetailRow icon={Clock} label="Planned DP" value={dp ?? "Unavailable"} />
                  </React.Fragment>
                );
              })}
              <Text style={styles.detailMuted}>
                Actual periods, maximum FDP and CAO DP, margins, latest on-blocks, and alcohol cutoff are not available in the roster feed.
              </Text>
            </View>
          )}

          {day.warnings.length > 0 && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Warnings</Text>
              {day.warnings.map((warning) => (
                <Text key={warning} style={styles.warningDetailText}>
                  {warning.replace(/_/g, " ")}
                </Text>
              ))}
            </View>
          )}
        </ScrollView>
      </SafeAreaView>
    </Modal>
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
            <Text style={styles.modalSubtitle}>{formatDisplayDate(day.date)}</Text>
          </View>
          <TouchableOpacity accessibilityRole="button" onPress={onClose} style={styles.iconButton}>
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
              <View style={styles.decisionTitleGroup}>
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
            </View>
          </View>

          <View style={styles.detailSection}>
            <Text style={styles.detailSectionTitle}>Duty Context</Text>
            <DetailRow icon={Plane} label="Arrival station" value={arrivalStationForDay(day) ?? "Unknown"} />
            {day.duty?.end && <DetailRow icon={Clock} label="Duty end" value={dutyClock(day, "end", mode)} />}
            {day.duty?.overnight_station && (
              <DetailRow icon={MapPin} label="Overnight" value={day.duty.overnight_station} />
            )}
          </View>

          {decision.manual_override && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Your Choice</Text>
              <DetailRow icon={CheckCircle} label="Manual choice" value={choiceLabel(decision.manual_override.choice)} />
              {decision.manual_override.status === "needs_review" && (
                <Text style={styles.detailMuted}>This choice needs review after a roster change.</Text>
              )}
            </View>
          )}

          {reasoning.length > 0 && (
            <View style={styles.detailSection}>
              <Text style={styles.detailSectionTitle}>Reasoning</Text>
              {reasoning.map((item) => (
                <Text key={item} style={styles.reasoningItem}>
                  {item}
                </Text>
              ))}
            </View>
          )}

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

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ color?: string; size?: number }>;
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <Icon color={Colors.light.secondary} size={16} />
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value}</Text>
    </View>
  );
}

function StatePanel({
  detail,
  icon,
  title,
}: {
  detail?: string;
  icon: "loading" | "error";
  title: string;
}) {
  return (
    <View style={styles.statePanel}>
      {icon === "loading" ? (
        <ActivityIndicator color={Colors.light.tint} size="small" />
      ) : (
        <AlertCircle color={Colors.light.danger} size={24} />
      )}
      <Text style={styles.stateTitle}>{title}</Text>
      {detail && <Text style={styles.stateDetail}>{detail}</Text>}
    </View>
  );
}

function formatShortDate(isoDate: string) {
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString([], {
    month: "short",
    day: "numeric",
  });
}

function formatHotel(hotel: Record<string, unknown>) {
  const hotelCode = typeof hotel.hotel_code === "string" ? hotel.hotel_code : null;
  const minutes = typeof hotel.minutes === "number" ? hotel.minutes : null;
  return [hotelCode ? `Hotel ${hotelCode}` : "Hotel available", minutes ? `${minutes} min` : null]
    .filter(Boolean)
    .join(" | ");
}

function decisionIcon(recommendation: StayVsHomeDecision["recommendation"]) {
  return recommendation === "go_home" ? HomeIcon : Building;
}

function decisionColor(recommendation: StayVsHomeDecision["recommendation"]) {
  if (recommendation === "needs_review") {
    return Colors.light.warning;
  }
  return recommendation === "go_home" ? Colors.light.success : Colors.light.tint;
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: Colors.light.background,
    flex: 1,
  },
  content: {
    paddingBottom: 32,
  },
  header: {
    padding: 20,
    paddingBottom: 10,
  },
  title: {
    color: Colors.light.text,
    fontSize: 28,
    fontWeight: "800",
    marginBottom: 4,
  },
  subtitle: {
    color: Colors.light.secondary,
    fontSize: 15,
    fontWeight: "600",
  },
  statePanel: {
    alignItems: "center",
    backgroundColor: Colors.light.card,
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    gap: 12,
    margin: 20,
    padding: 24,
  },
  stateTitle: {
    color: Colors.light.text,
    fontSize: 18,
    fontWeight: "800",
    textAlign: "center",
  },
  stateDetail: {
    color: Colors.light.secondary,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    textAlign: "center",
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
    fontWeight: "800",
  },
  weekSection: {
    marginTop: 12,
  },
  weekTitle: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "800",
    marginBottom: 8,
    marginHorizontal: 20,
  },
  overnightCard: {
    marginHorizontal: 32,
    marginVertical: 5,
  },
  dayCard: {
    alignItems: "flex-start",
    backgroundColor: Colors.light.card,
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    marginHorizontal: 20,
    marginVertical: 5,
    minHeight: 86,
    padding: 12,
  },
  dagjeOverCard: {
    minHeight: 0,
  },
  offDayCard: {
    ...offDaySurface,
    minHeight: 68,
    paddingVertical: 10,
  },
  missingDayCard: {
    borderStyle: "dashed",
  },
  dayDateColumn: {
    alignItems: "center",
    borderRightColor: Colors.light.border,
    borderRightWidth: 1,
    marginRight: 12,
    minWidth: 44,
    paddingRight: 10,
  },
  weekdayText: {
    color: Colors.light.secondary,
    fontSize: 12,
    fontWeight: "800",
  },
  dayNumberText: {
    color: Colors.light.text,
    fontSize: 22,
    fontWeight: "800",
    marginTop: 2,
  },
  dayContent: {
    flex: 1,
    gap: 8,
  },
  dayHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  dayTitleGroup: {
    flex: 1,
  },
  dayTitle: {
    color: Colors.light.text,
    fontSize: 16,
    fontWeight: "800",
  },
  dayMeta: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "700",
    marginTop: 2,
  },
  mutedText: {
    color: Colors.light.secondary,
    fontSize: 14,
    fontWeight: "600",
  },
  flightList: {
    gap: 8,
  },
  decisionMarker: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    minHeight: 30,
    paddingHorizontal: 10,
  },
  decisionMarkerReview: {
    backgroundColor: `${Colors.light.warning}18`,
  },
  decisionMarkerConfirmed: {
    backgroundColor: `${Colors.light.success}18`,
  },
  decisionMarkerText: {
    fontSize: 13,
    fontWeight: "800",
  },
  decisionMarkerReviewText: {
    color: Colors.light.warning,
  },
  decisionMarkerConfirmedText: {
    color: Colors.light.success,
  },
  warningRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6,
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
    borderBottomColor: Colors.light.border,
    borderBottomWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 18,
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
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  modalContent: {
    gap: 12,
    padding: 18,
    paddingBottom: 36,
  },
  detailSection: {
    backgroundColor: Colors.light.card,
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    gap: 10,
    padding: 14,
  },
  detailSectionTitle: {
    color: Colors.light.text,
    fontSize: 16,
    fontWeight: "800",
  },
  detailRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  detailLabel: {
    color: Colors.light.secondary,
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
  },
  detailValue: {
    color: Colors.light.text,
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    textAlign: "right",
  },
  detailFlightRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  detailFlightText: {
    flex: 1,
  },
  detailFlightTitle: {
    color: Colors.light.text,
    fontSize: 15,
    fontWeight: "800",
  },
  detailMuted: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
  },
  warningDetailText: {
    color: Colors.light.warning,
    fontSize: 14,
    fontWeight: "700",
  },
  decisionDetailHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
  },
  decisionTitleGroup: {
    flex: 1,
  },
  decisionDetailTitle: {
    fontSize: 18,
    fontWeight: "800",
  },
  reasoningItem: {
    color: Colors.light.secondary,
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
  },
  openDecisionsButton: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: Colors.light.tint,
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: 16,
  },
  openDecisionsButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "800",
  },
});
