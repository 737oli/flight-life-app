import React, { useEffect, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ChevronRight, Timer } from "lucide-react-native";
import Colors from "@/constants/Colors";
import type { AmsTurnaround } from "@/services/backendApi";
import { countdownText, timingLabel } from "@/services/turnaroundPresentation";

const palette = Colors.light;
const visitLabel = (brief: AmsTurnaround) => brief.minutes_at_bmc === null
  ? "BMC time unconfirmed" : `${brief.minutes_at_bmc} min at BMC`;

export function TurnaroundReference({ brief, onPress }: { brief: AmsTurnaround; onPress: () => void }) {
  return <TouchableOpacity accessibilityRole="button" onPress={onPress} style={styles.reference}>
    <Timer size={17} color={brief.worth_visit === false ? palette.warning : palette.tint} />
    <View style={styles.flex}>
      <Text style={styles.bold}>AMS turnaround</Text>
      <Text style={styles.muted}>{visitLabel(brief)}{brief.provisional ? " · Provisional" : ""}</Text>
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
  return value ? <Text style={[styles.counter, mode === "transport" && styles.transportCounter, value === "Go now" && styles.goNow]}>{value}</Text> : null;
}

export function TurnaroundDetails({ brief }: { brief: AmsTurnaround }) {
  return <View style={styles.details}>
    <Text style={styles.heading}>AMS turnaround</Text>
    <Text style={styles.bold}>{visitLabel(brief)}</Text>
    {brief.worth_visit === false && <Text style={styles.warning}>Below your {brief.minimum_minutes} min minimum</Text>}
    <View style={styles.line}><Text style={styles.muted}>On-blocks ({brief.on_blocks_source})</Text>
      <Text style={styles.bold}>{timingLabel(brief.on_blocks_at)}</Text></View>
    <View style={styles.line}><Text style={styles.muted}>At BMC</Text>
      <Text style={styles.bold}>{timingLabel(brief.at_bmc)}</Text></View>
    <View style={styles.line}><Text style={styles.muted}>If at BMC, leave by</Text>
      <DepartureCountdown until={brief.leave_bmc_at} /><Text style={styles.bold}>{timingLabel(brief.leave_bmc_at)}</Text></View>
    {brief.provisional && <Text style={styles.muted}>Provisional · based on {brief.departure_source === "tobt" ? "TOBT" : "scheduled departure"}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  reference: { flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6, paddingHorizontal: 10 },
  flex: { flex: 1 },
  details: { gap: 8 },
  heading: { color: palette.text, fontSize: 17, fontWeight: "700" },
  bold: { color: palette.text, fontWeight: "700" },
  muted: { color: palette.secondary, fontSize: 13 },
  warning: { color: palette.warning, fontSize: 13, fontWeight: "600" },
  line: { flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" },
  counter: { color: palette.tint, backgroundColor: palette.tint + "14", paddingHorizontal: 6,
    paddingVertical: 2, borderRadius: 4, fontWeight: "700", fontVariant: ["tabular-nums"] },
  transportCounter: { fontSize: 11, paddingHorizontal: 4 },
  goNow: { color: "#92400e", backgroundColor: "#fef3c7" },
});
