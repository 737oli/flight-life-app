import type { ScheduleDay } from "./backendApi";

export function layoverClock(value: string | null, zone: string, withDay = false) {
  if (!value || !/(Z|[+-]\d\d:\d\d)$/i.test(value)) return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  const options = { timeZone: zone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;
  const time = new Intl.DateTimeFormat("en-GB", options).format(date);
  const day = withDay ? new Intl.DateTimeFormat("en-GB", { timeZone: zone, weekday: "short" }).format(date) + " " : "";
  return `${day}${time}${zone === "UTC" ? "Z" : ""}`;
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
export function pickupsBeforeFlight(day: ScheduleDay, sequence: number) {
  return (day.layover_pickups ?? []).filter(pickup => {
    const duty = day.duties?.find(item => item.sequence === pickup.duty_sequence);
    return (duty?.flight_sequences[0] ?? day.flights[0]?.sequence) === sequence;
  });
}
