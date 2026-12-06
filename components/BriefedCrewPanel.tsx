import React, { useEffect, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { BadgeCheck, Plane, RefreshCw, UserRound, Users } from "lucide-react-native";
import Colors from "@/constants/Colors";
import { fetchBriefedCrew, type BriefedCrew } from "@/services/backendApi";
import { crewRoleIcon, groupCrew, watchCrew } from "@/services/briefedCrew";
import { styles } from "./flightDashboardStyles";

const roleIcons = { pilot: Plane, purser: BadgeCheck, cabin: Users, other: UserRound };

export function BriefedCrewPanel({ legId, revision }: { legId?: number | null; revision: number }) {
  const [attempt, retry] = useState(0);
  const [result, setResult] = useState<BriefedCrew | null>(null);
  useEffect(() => {
    setResult(null);
    if (!legId) return;
    return watchCrew(fetchBriefedCrew(legId), setResult,
      () => setResult({ status: "unavailable", issued_at_utc: null, crew: [] }));
  }, [legId, revision, attempt]);
  const status = !legId ? "unavailable" : result?.status;
  return <View style={styles.detailSection}>
    <View style={styles.detailSectionHeader}>
      <Text style={styles.detailSectionTitle}>Briefed crew</Text>
      {!!legId && <TouchableOpacity accessibilityRole="button" accessibilityLabel="Refresh briefed crew"
        style={styles.refreshButton} onPress={() => retry(n => n + 1)}>
        {status === "unavailable" ? <Text style={styles.detailLabel}>Retry</Text> : <RefreshCw size={16} color={Colors.light.tint} />}
      </TouchableOpacity>}
    </View>
    {status === "available" && result ? <View style={styles.opsDetailList}>
      {groupCrew(result.crew).map(([role, names]) => {
        const Icon = roleIcons[crewRoleIcon(role)];
        return <View key={role} style={styles.detailRow}>
          <Icon size={17} color={Colors.light.tint} accessible={false} />
          <View style={styles.detailRowContent}>
            <Text style={styles.detailLabel}>{role}</Text>
            {names.map((name, i) => <Text key={i} style={styles.detailValue}>{name}</Text>)}
          </View>
        </View>;
      })}
    </View>
      : <Text style={styles.detailMuted}>{status === "unavailable" ? "Flight Desk unavailable"
        : status === "unclear" ? "Crew assignment unclear" : status === "not_found"
          ? "No briefing for this flight" : "Loading briefing..."}</Text>}
  </View>;
}
