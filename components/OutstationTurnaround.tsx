import { Timer } from "lucide-react-native";
import { Text, View } from "react-native";
import Colors from "@/constants/Colors";
import type { ScheduleDay } from "@/services/backendApi";
import { outstationTurnaroundMinutes, turnaroundDurationLabel } from "@/services/turnaroundPresentation";
import { styles } from "./flightDashboardStyles";

export function OutstationTurnaround({ day, flightIndex }: { day: ScheduleDay; flightIndex: number }) {
  const minutes = outstationTurnaroundMinutes(day, flightIndex);
  if (minutes === null) return null;

  return <View style={styles.turnaroundReference}>
    <Timer size={17} color={Colors.light.secondary} />
    <Text style={styles.turnaroundCaption}>{turnaroundDurationLabel(minutes)} turnaround</Text>
  </View>;
}
