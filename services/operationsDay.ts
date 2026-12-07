import type { ScheduleDay, ScheduleFlight } from "./backendApi";
import { amsterdamIsoDate } from "./decisionSchedule";

export function isOperationsDay(departure: string, today: string) {
  if (!/(Z|[+-]\d{2}:\d{2})$/i.test(departure)) return departure.slice(0, 10) === today;
  const stamp = new Date(departure);
  return Number.isFinite(stamp.getTime()) && amsterdamIsoDate(stamp) === today;
}

export function sameDayFlights(days: ScheduleDay[], now: number) {
  const today = amsterdamIsoDate(new Date(now));
  return days.flatMap(day => day.flights.flatMap(flight => {
    const stamp = flight.operations_departure_at ?? flight.departure_at_utc
      ?? legacyDeparture(day.date, flight);
    if (!flight.flight_leg_id || !stamp || !isOperationsDay(stamp, today)) return [];
    return [{ day, flight, departureAt: Date.parse(stamp) }];
  }));
}

function legacyDeparture(day: string, flight: ScheduleFlight) {
  const clock = flight.scheduled_departure_time;
  return clock && /^\d{4}$/.test(clock) ? `${day}T${clock.slice(0, 2)}:${clock.slice(2)}:00` : null;
}
