import { formatRosterTime } from "./schedulePresentation";
import type { ScheduleDay } from "./backendApi";

export type TimeMode = "utc" | "local";
export const timeModeLabel = (mode: TimeMode) => mode === "utc" ? "UTC" : "Local time";
export const AMS_TIME_ZONE = "Europe/Amsterdam";

const formatters = new Map<string, Intl.DateTimeFormat>();
function clockParts(stamp: number, zone: string | undefined) {
  const key = zone ?? "";
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
    formatters.set(key, formatter);
  }
  const parts = Object.fromEntries(formatter.formatToParts(stamp).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/**
 * A station time needs a known IANA zone; no zone keeps the instant in UTC.
 * Only app metadata opts into the device clock.
 */
export function displayTime(value: string | null | undefined, mode: TimeMode, options: {
  zone?: string | null; device?: boolean; rosterDate?: string; day?: boolean;
} = {}): string | null {
  if (!value || !/T.*(?:Z|[+-]\d\d:\d\d)$/i.test(value)) return null;
  const stamp = Date.parse(value);
  if (!Number.isFinite(stamp)) return null;
  let zone = mode === "local" ? options.device ? undefined : options.zone || "UTC" : "UTC";
  let parts;
  try { parts = clockParts(stamp, zone); } catch { zone = "UTC"; parts = clockParts(stamp, zone); }
  const { date, time } = parts;
  const showDate = options.day || (options.rosterDate != null && date !== options.rosterDate);
  const prefix = showDate ? `${date.slice(8)} ${new Intl.DateTimeFormat("en-GB", {
    month: "short", timeZone: "UTC",
  }).format(new Date(date + "T12:00:00Z"))} ` : "";
  const local = mode === "local" && (options.device || (zone !== "UTC" && !!zone));
  if (!local) return `${prefix}${time}Z`;

  // Distinguish repeated wall times when clocks move back.
  const repeats = [-120, -60, -30, 30, 60, 120].some(minutes => {
    const other = clockParts(stamp + minutes * 60_000, zone);
    return other.date === date && other.time === time;
  });
  if (repeats) {
    const offset = Math.round((Date.parse(`${date}T${time}:00Z`) - Math.floor(stamp / 60_000) * 60_000) / 60_000);
    const absolute = Math.abs(offset);
    return `${prefix}${time} UTC${offset < 0 ? "-" : "+"}${Math.floor(absolute / 60)}${absolute % 60 ? ":" + String(absolute % 60).padStart(2, "0") : ""}`;
  }
  return `${prefix}${time} ${options.device ? "Local" : "LT"}`;
}

export function rosterClock(instant: string | null | undefined, clock: string | null | undefined,
  mode: TimeMode, zone: string | null | undefined, rosterDate?: string) {
  return displayTime(instant, mode, { zone, rosterDate }) ??
    (clock ? `${formatRosterTime(clock)} roster time` : "—");
}

export function providerClock(value: string | null | undefined, mode: TimeMode,
  zone?: string | null, rosterDate?: string) {
  if (!value) return "—";
  const stamp = displayTime(value, mode, { zone, rosterDate });
  if (stamp) return stamp;
  const clock = value.match(/(?:^|T)(\d{2}):?(\d{2})(?::\d{2})?$/);
  return clock ? `${clock[1]}:${clock[2]} (source)` : "—";
}

export function dutyClock(day: ScheduleDay, edge: "start" | "end", mode: TimeMode) {
  const duty = day.duty;
  const instant = edge === "start" ? duty?.start_at_utc : duty?.end_at_utc;
  const stations = new Set([
    ...(day.duties ?? []).filter(block => instant && (edge === "start" ? block.start_at_utc : block.end_at_utc) === instant)
      .map(block => edge === "start" ? block.check_in_airport : block.check_out_airport),
    ...(day.activities ?? []).filter(activity => instant && (edge === "start" ? activity.start_utc : activity.end_utc) === instant)
      .map(activity => activity.station),
  ]);
  const station = stations.size === 1 ? [...stations][0] : null;
  const value = rosterClock(instant, duty?.[edge], mode, station ? day.station_timezones?.[station] : null, day.date);
  return !instant && duty?.end_next_day && edge === "end" ? `${value} (+1 day)` : value;
}
