import React, { type ReactNode } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Plane } from "lucide-react-native";
import Colors from "@/constants/Colors";
import type { ScheduleFlight } from "@/services/backendApi";
import { flightMovementLabel } from "@/services/rosterPresentation";
import { rosterClock } from "@/services/timeDisplay";
import { useTimeDisplay } from "@/services/TimeDisplayProvider";
import { styles } from "./flightDashboardStyles";

export function RosterFlightRow({ flight, onPress, rosterDate, stationTimezones, highlighted, children }: {
  flight: ScheduleFlight;
  onPress: () => void;
  rosterDate?: string;
  stationTimezones?: Record<string, string>;
  highlighted?: boolean;
  children?: ReactNode;
}) {
  const { mode } = useTimeDisplay();
  const movement = flightMovementLabel(flight);
  const departure = rosterClock(flight.departure_at_utc, flight.scheduled_departure_time, mode,
    stationTimezones?.[flight.dep_airport], rosterDate);
  const arrival = rosterClock(flight.arrival_at_utc, flight.scheduled_arrival_time, mode,
    stationTimezones?.[flight.arr_airport], rosterDate);
  return (
    <TouchableOpacity accessibilityRole="button" onPress={onPress}
      style={[styles.flightRow, highlighted && { borderColor: Colors.light.tint }]}>
      <Plane color={Colors.light.tint} size={16} />
      <View style={styles.flightMain}>
        <Text style={styles.flightTitle}>{flight.flight_number}{movement ? ` · ${movement}` : ""}</Text>
        <Text style={styles.flightRoute}>{flight.dep_airport} {departure} → {flight.arr_airport} {arrival}</Text>
        {children}
      </View>
      {flight.aircraft_code && <Text style={styles.aircraftCode}>{flight.aircraft_code}</Text>}
    </TouchableOpacity>
  );
}
