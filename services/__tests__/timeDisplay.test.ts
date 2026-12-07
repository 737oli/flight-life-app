import { displayTime, dutyClock, providerClock, rosterClock } from "../timeDisplay";
import type { ScheduleDay } from "../backendApi";

test("UTC is independent of the station; local uses the event's airport and exposes day rollover", () => {
  const stamp = "2026-12-07T23:35:00Z";
  const date = { rosterDate: "2026-12-07" };
  expect(displayTime(stamp, "utc", { ...date, zone: "Europe/Warsaw" })).toBe("23:35Z");
  expect(displayTime(stamp, "local", { ...date, zone: "Europe/Warsaw" })).toBe("08 Dec 00:35 LT");
  expect(displayTime(stamp, "local", { ...date, zone: "Europe/London" })).toBe("23:35 LT");
  expect(displayTime(stamp, "utc", { day: true })).toBe("07 Dec 23:35Z");
  expect(displayTime("2026-12-07T23:35:00", "local", { zone: "Europe/Warsaw" })).toBeNull();
});

test("DST adjusts spring times and distinguishes two fall-back instants", () => {
  const zone = "Europe/Amsterdam";
  expect(displayTime("2026-03-29T00:55:00Z", "local", { zone })).toBe("01:55 LT");
  expect(displayTime("2026-03-29T01:05:00Z", "local", { zone })).toBe("03:05 LT");
  expect(displayTime("2026-10-25T00:30:00Z", "local", { zone })).toBe("02:30 UTC+2");
  expect(displayTime("2026-10-25T01:30:00Z", "local", { zone })).toBe("02:30 UTC+1");
});

test("unknown zones keep zoned instants in UTC; a legacy clock never inherits the phone zone", () => {
  expect(displayTime("2026-12-07T10:35:00+02:00", "local", { zone: "Unknown/Airport" })).toBe("08:35Z");
  expect(rosterClock(null, "0835", "local", "Europe/Amsterdam")).toBe("08:35 roster time");
  expect(providerClock("2026-12-07T08:35:00", "local", "Europe/Amsterdam")).toBe("08:35 (source)");
});

test("duty starts and ends use their own station, not the last or the first flight for both", () => {
  const start = "2026-12-07T19:00:00Z";
  const end = "2026-12-07T23:10:00Z";
  const day: ScheduleDay = {
    date: "2026-12-07", weekday: "Mon", kind: "flight_duty", flights: [], hotel: null, taxis: [], warnings: [],
    duty: { type: "Fld", start: "1900", end: "2310", end_next_day: false, overnight_station: null,
      start_at_utc: start, end_at_utc: end },
    duties: [{ sequence: 1, start_at_utc: start, end_at_utc: end, check_in_airport: "LHR", check_out_airport: "AMS",
      flight_sequences: [], reported_fdp_minutes: null }],
    station_timezones: { LHR: "Europe/London", AMS: "Europe/Amsterdam" },
  };
  expect(dutyClock(day, "start", "local")).toBe("19:00 LT");
  expect(dutyClock(day, "end", "local")).toBe("08 Dec 00:10 LT");
});
