import type { LayoverDetail, LayoverPreview, ScheduleDay } from "./backendApi";
import { displayTime, type TimeMode } from "./timeDisplay";

export type OvernightStay = { arrivalDay: string; plan: LayoverPreview };

export function layoverArrivalDisplay(plan: LayoverPreview, taxi: LayoverDetail["to_hotel"], mode: TimeMode) {
  const options = { zone: plan.timezone, day: true };
  const arrival = displayTime(taxi?.eta_at, mode, options);
  if (arrival) return { label: "Hotel arrival", time: arrival,
    note: taxi?.source === "tomtom_no_traffic" ? "Estimate without traffic" : "Estimated" };

  const offDuty = displayTime(plan.off_duty_at, mode, options);
  return offDuty ? { label: "Planned off duty", time: offDuty, note: null }
    : { label: "Hotel arrival", time: null, note: null };
}

export function overnightStayAfter(day: ScheduleDay): OvernightStay | null {
  if (day.layover) return { arrivalDay: day.date, plan: day.layover };
  if (day.layover_continuation) {
    return { arrivalDay: day.layover_continuation.arrival_day, plan: day.layover_continuation };
  }
  return null;
}

export function dashboardDutyDays(days: ScheduleDay[]): ScheduleDay[] {
  return days.filter(day => day.kind === "flight_duty" || day.kind === "other_duty").slice(0, 2);
}

export function dashboardDutyTimeline(days: ScheduleDay[]) {
  const firstFlightDay = days.find(day => day.kind === "flight_duty" || day.flights.length > 0);
  return days.map((day, index) => {
    const pickups = day === firstFlightDay ? day.layover_pickups : undefined;
    const pickup = pickups?.length === 1 ? pickups[0] : null;
    const precedingStay = index > 0 ? overnightStayAfter(days[index - 1]) : null;
    return {
      day,
      morningStay: pickup && pickup.arrival_day !== precedingStay?.arrivalDay
        ? { arrivalDay: pickup.arrival_day, plan: pickup }
        : null,
      eveningStay: overnightStayAfter(day),
    };
  });
}

export function hotelWeatherLabel(code: number | null) {
  if (code === null) return null;
  if (code === 0) return "Clear";
  if (code <= 3) return "Cloudy";
  if (code <= 48) return "Fog";
  if (code >= 95) return "Thunderstorms";
  if ((code >= 71 && code <= 77) || code >= 85) return "Snow";
  return "Rain";
}
