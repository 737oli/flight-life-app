import React, { useEffect, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ChevronRight, RefreshCw, Timer, X } from "lucide-react-native";
import Colors from "@/constants/Colors";
import type { AmsTurnaround } from "@/services/backendApi";
import { countdownText, turnaroundDurationLabel, turnaroundTimingStatus, type TurnaroundBrief, type TurnaroundTimingStatus } from "@/services/turnaroundPresentation";
import { useTimeDisplay } from "@/services/TimeDisplayProvider";
import { AMS_TIME_ZONE, providerClock } from "@/services/timeDisplay";
import { styles as sheet } from "./flightDashboardStyles";

const palette = Colors.light;
const visitLabel = (brief: AmsTurnaround) => brief.minutes_at_bmc === null
  ? "BMC time unconfirmed" : `${turnaroundDurationLabel(brief.minutes_at_bmc)} at BMC`;

export function TurnaroundReference({ brief, onPress }: { brief: AmsTurnaround; onPress: () => void }) {
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={styles.reference}>
    <Timer size={17} color={brief.worth_visit === false ? palette.warning : palette.tint} />
    <View style={styles.flex}>
      <Text style={styles.bold}>AMS turnaround</Text>
      <Text style={styles.muted}>{visitLabel(brief)}</Text>
    </View>
    <ChevronRight size={17} color={palette.tint} />
  </TouchableOpacity>;
}

export function DepartureCountdown({ until, mode = "bmc" }: { until: string | null; mode?: "bmc" | "transport" }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (countdownText(until, Date.now()) === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [until]);
  const value = countdownText(until, now, mode);
  if (!value) return null;
  if (value === "Time passed") return <Text style={sheet.operationsBadge}>{value}</Text>;
  return <Text style={[styles.counter, (mode === "transport" || value === "Go now") && styles.compactCounter,
    value === "Go now" && styles.goNow]}>{value}</Text>;
}

export function TurnaroundModal({ brief, planned, rosterDate, onClose, onRefresh, refreshing, visible }: {
  brief: TurnaroundBrief | null;
  planned?: AmsTurnaround | null;
  rosterDate?: string;
  onClose: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
  visible: boolean;
}) {
  return <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible={visible}>
    <SafeAreaView style={sheet.modalContainer}>
      <View style={[sheet.modalHeader, sheet.flightModalHeader]}>
        <Text accessibilityRole="header" style={[sheet.modalTitleGroup, sheet.modalTitle]}>AMS turnaround</Text>
        {onRefresh && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Refresh turnaround"
          disabled={refreshing} onPress={onRefresh} style={sheet.iconButton}>
          {refreshing ? <ActivityIndicator color={palette.tint} size="small" /> : <RefreshCw color={palette.tint} size={16} />}
        </TouchableOpacity>}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close turnaround details" onPress={onClose} style={sheet.iconButton}>
          <X color={palette.text} size={22} />
        </TouchableOpacity>
      </View>
      <ScrollView contentContainerStyle={sheet.modalContent}>
        {brief && <View style={[sheet.detailSection, styles.totals]}>
          <View style={styles.flex}>
            <Text style={styles.muted}>Total turnaround</Text>
            <Text style={styles.total}>{turnaroundDurationLabel(brief.turnaround_minutes)}</Text>
          </View>
          <View style={[styles.flex, styles.bmcTotal]}>
            <Text style={styles.muted}>Time at BMC</Text>
            <Text style={[styles.total, brief.worth_visit === false && styles.belowMinimum]}>
              {turnaroundDurationLabel(brief.minutes_at_bmc)}
            </Text>
          </View>
        </View>}
        <View style={sheet.detailSection}>
          <View style={styles.tableHeader}>
            <Text accessibilityRole="header" style={[sheet.detailSectionTitle, sheet.operationsHeadingTitle]}>Time Table</Text>
            {brief && <Text style={[sheet.operationsBadge, brief.timingSource === "Live" && sheet.operationsBadgeLive]}>{brief.timingSource}</Text>}
          </View>
          {brief ? <TurnaroundDetails brief={brief} planned={planned} rosterDate={rosterDate} showVisitTime={false} /> : <Text style={sheet.detailMuted}>Turnaround details unavailable.</Text>}
        </View>
      </ScrollView>
    </SafeAreaView>
  </Modal>;
}

export function TurnaroundDetails({ brief, planned, rosterDate, showVisitTime = true }: {
  brief: TurnaroundBrief;
  planned?: AmsTurnaround | null;
  rosterDate?: string;
  showVisitTime?: boolean;
}) {
  const observed = brief.timingSource !== "Scheduled";
  const inbound = observed && brief.on_blocks_source !== "scheduled";
  const outbound = observed && brief.departure_source === "tobt";
  return <View style={styles.details}>
    {showVisitTime && <Text style={[styles.bold, brief.worth_visit === false && styles.belowMinimum]}>{visitLabel(brief)}</Text>}
    <TimingRow label="On-blocks" time={brief.on_blocks_at} rosterDate={rosterDate}
      status={inbound ? turnaroundTimingStatus(brief.on_blocks_at, planned?.on_blocks_at) : null} showStatus />
    <TimingRow label="At BMC" time={brief.at_bmc} rosterDate={rosterDate}
      status={inbound ? turnaroundTimingStatus(brief.at_bmc, planned?.at_bmc) : null} />
    <TimingRow label="Leave BMC by" time={brief.leave_bmc_at} rosterDate={rosterDate}
      status={outbound ? turnaroundTimingStatus(brief.leave_bmc_at, planned?.leave_bmc_at) : null}
      countdown={<DepartureCountdown until={brief.leave_bmc_at} />} />
    <TimingRow label="Off-blocks" time={brief.off_blocks_at} rosterDate={rosterDate}
      status={outbound ? turnaroundTimingStatus(brief.off_blocks_at, planned?.off_blocks_at) : null} showStatus neutralEarly />
  </View>;
}

function TimingRow({ label, time, rosterDate, status, countdown, showStatus, neutralEarly }: {
  label: string;
  time?: string | null;
  rosterDate?: string;
  status: TurnaroundTimingStatus | null;
  countdown?: React.ReactNode;
  showStatus?: boolean;
  neutralEarly?: boolean;
}) {
  const { mode } = useTimeDisplay();
  const early = status === "Early" && !neutralEarly;
  const delayed = status === "Delayed";
  return <View style={styles.line}>
    <View style={styles.timingLabel}>
      <Text style={styles.muted}>{label}</Text>
      {showStatus && status && <Text style={[sheet.operationsBadge, early && sheet.operationsBadgeLive, delayed && sheet.delayedBadge]}>{status}</Text>}
      {countdown}
    </View>
    <Text style={[styles.bold, styles.rowTime, early && styles.earlyTime, delayed && styles.lateTime]}>
      {providerClock(time, mode, AMS_TIME_ZONE, rosterDate)}
    </Text>
  </View>;
}

const styles = StyleSheet.create({
  reference: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, paddingHorizontal: 10 },
  flex: { flex: 1 },
  totals: { flexDirection: "row", gap: 12 },
  bmcTotal: { borderLeftWidth: 1, borderLeftColor: palette.border, paddingLeft: 12 },
  total: { color: palette.text, fontSize: 18, fontWeight: "800", fontVariant: ["tabular-nums"] },
  details: { gap: 8 },
  bold: { color: palette.text, fontWeight: "700" },
  muted: { color: palette.secondary, fontSize: 13 },
  belowMinimum: { color: "#a84b0e" },
  earlyTime: { color: "#166534" },
  lateTime: { color: "#b91c1c" },
  tableHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 10 },
  timingLabel: { flex: 1, flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  line: { flexDirection: "row", gap: 8, alignItems: "center" },
  rowTime: { flexShrink: 0 },
  counter: { color: palette.tint, backgroundColor: palette.tint + "14", paddingHorizontal: 6,
    paddingVertical: 2, borderRadius: 4, fontWeight: "700", fontVariant: ["tabular-nums"] },
  compactCounter: { fontSize: 11, paddingHorizontal: 4 },
  goNow: { color: "#92400e", backgroundColor: "#fef3c7" },
});
