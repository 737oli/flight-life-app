import React, { type ReactNode } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Plane } from "lucide-react-native";
import Colors from "@/constants/Colors";
import type { ScheduleFlight } from "@/services/backendApi";
import { flightMovementLabel, formatRosterInstant } from "@/services/rosterPresentation";
import { formatRosterTime } from "@/services/schedulePresentation";
import { styles } from "./flightDashboardStyles";

export function RosterFlightRow({ flight, onPress, rosterDate, highlighted, children }: {
  flight: ScheduleFlight;
  onPress: () => void;
  rosterDate?: string;
  highlighted?: boolean;
  children?: ReactNode;
}) {
  const movement = flightMovementLabel(flight);
  const departure = rosterDate && flight.departure_at_utc
    ? formatRosterInstant(flight.departure_at_utc, rosterDate)
    : formatRosterTime(flight.scheduled_departure_time);
  const arrival = rosterDate && flight.arrival_at_utc
    ? formatRosterInstant(flight.arrival_at_utc, rosterDate)
    : formatRosterTime(flight.scheduled_arrival_time);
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
