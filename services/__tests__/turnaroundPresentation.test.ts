import { countdownText, outstationTurnaroundMinutes, selectBrief, standChip, turnaroundDurationLabel, turnaroundTimingStatus } from "../turnaroundPresentation";
import type { AmsTurnaround, ScheduleDay } from "../backendApi";
import type { OperationAnnotation } from "../operationsSnapshotCache";

const outstationDay: ScheduleDay = {
  date: "2026-12-08", weekday: "Tue", kind: "flight_duty", duty: null,
  hotel: null, taxis: [], warnings: [],
  flights: [
    { sequence: 1, flight_number: "ZZ101", dep_airport: "AMS", arr_airport: "TST",
      scheduled_departure_time: "2200", scheduled_arrival_time: "2340", aircraft_code: null,
      arrival_at_utc: "2026-12-08T23:40:00Z" },
    { sequence: 2, flight_number: "ZZ102", dep_airport: "TST", arr_airport: "AMS",
      scheduled_departure_time: "0025", scheduled_arrival_time: "0200", aircraft_code: null,
      departure_at_utc: "2026-12-09T00:25:00Z" },
  ],
};

test("scheduled outstation turns work across UTC midnight within one duty", () => {
  const day: ScheduleDay = { ...outstationDay, duties: [{
    sequence: 1, start_at_utc: "2026-12-08T21:00:00Z", end_at_utc: "2026-12-09T02:30:00Z",
    check_in_airport: "AMS", check_out_airport: "AMS", flight_sequences: [1, 2], reported_fdp_minutes: null,
  }] };
  expect(outstationTurnaroundMinutes(day, 0)).toBeNull();
  expect(outstationTurnaroundMinutes(day, 1)).toBe(45);
  expect(outstationTurnaroundMinutes({ ...day, duties: [
    { ...day.duties![0], flight_sequences: [1] },
    { ...day.duties![0], sequence: 2, flight_sequences: [2] },
  ] }, 1)).toBeNull();
});

test.each([
  ["different station", {}, { dep_airport: "SYN" }],
  ["AMS", { arr_airport: "AMS" }, { dep_airport: "AMS" }],
  ["missing intervening leg", {}, { sequence: 3 }],
  ["missing time", {}, { departure_at_utc: null, scheduled_departure_time: null }],
  ["invalid time order", {}, { departure_at_utc: "2026-12-08T23:20:00Z" }],
  ["deadhead", {}, { movement_kind: "deadhead" as const }],
])("omits a turn for %s", (_label, inbound, outbound) => {
  expect(outstationTurnaroundMinutes({ ...outstationDay, flights: [
    { ...outstationDay.flights[0], ...inbound }, { ...outstationDay.flights[1], ...outbound },
  ] }, 1)).toBeNull();
});

test("uses consecutive legs on the same UTC date for an older roster without explicit duties", () => {
  const flights = [outstationDay.flights[0], { ...outstationDay.flights[1], departure_at_utc: "2026-12-08T23:55:00Z" }];
  expect(outstationTurnaroundMinutes({ ...outstationDay, flights }, 1)).toBe(15);
  expect(outstationTurnaroundMinutes({ ...outstationDay, flights, coverage: "published" }, 1)).toBeNull();
  expect(outstationTurnaroundMinutes({ ...outstationDay, flights, duty: {
    type: "Fld", start: null, end: null, end_next_day: false, overnight_station: "TST",
  } }, 1)).toBeNull();
  expect(outstationTurnaroundMinutes(outstationDay, 1)).toBeNull();
});

test("uses printed clocks at the same station on a local roster", () => {
  const flights = [
    { ...outstationDay.flights[0], arrival_at_utc: null, scheduled_arrival_time: "1435" },
    { ...outstationDay.flights[1], departure_at_utc: null, scheduled_departure_time: "1520" },
  ];
  expect(outstationTurnaroundMinutes({ ...outstationDay, flights }, 1)).toBe(45);
  expect(outstationTurnaroundMinutes({ ...outstationDay, flights: [
    flights[0], { ...flights[1], scheduled_departure_time: "0020" },
  ] }, 1)).toBeNull();
  expect(outstationTurnaroundMinutes({ ...outstationDay, flights: [
    flights[0], { ...flights[1], scheduled_departure_time: "1560" },
  ] }, 1)).toBeNull();
});

test("turnaround durations switch to hours and minutes only above 60 minutes", () => {
  expect(turnaroundDurationLabel(null)).toBe("—");
  expect(turnaroundDurationLabel(0)).toBe("0 min");
  expect(turnaroundDurationLabel(60)).toBe("60 min");
  expect(turnaroundDurationLabel(61)).toBe("01:01");
  expect(turnaroundDurationLabel(120)).toBe("02:00");
});

test("chips name the action only when the backend classified a stand", () => {
  expect(standChip("B93", "bus")).toBe("Bus B93");
  expect(standChip("B24", "walk")).toBe("Walk B24");
  expect(standChip("E02", null)).toBe("Stand E02");
  expect(standChip(null, null)).toBeNull();
});

test("cached observations stay provisional and never carry into a changed roster pair", () => {
  const plan: AmsTurnaround = {
    basis: "leg-pair-a", inbound_id: 1, outbound_id: 2, on_blocks_at: null, at_bmc: null,
    leave_bmc_at: null, on_blocks_source: "scheduled", departure_source: "scheduled",
    minutes_at_bmc: 30, minimum_minutes: 30, worth_visit: true, provisional: true,
  };
  const updated: AmsTurnaround = { ...plan, minutes_at_bmc: 25, worth_visit: false,
    provisional: false, on_blocks_source: "actual", departure_source: "tobt",
    on_blocks_at: "2026-03-08T12:15:00Z", off_blocks_at: "2026-03-08T13:50:00Z" };
  const outbound = { source: "live", turnaround: updated } as OperationAnnotation;
  expect(selectBrief(plan, outbound, null, false)).toEqual({ ...updated, timingSource: "Live" });
  expect(selectBrief(plan, { ...outbound, source: "last_known" }, null, false)).toMatchObject({ provisional: true, timingSource: "Last known" });
  expect(selectBrief(plan, outbound, null, true)?.timingSource).toBe("Last known");
  expect(selectBrief(plan, null, null, false)?.timingSource).toBe("Scheduled");
  expect(selectBrief(plan, { ...outbound, turnaround: plan }, null, false)?.timingSource).toBe("Scheduled");
  expect(selectBrief(plan, { ...outbound, turnaround: plan }, { source: "live", following_turnaround: updated } as OperationAnnotation, false)?.timingSource).toBe("Live");
  expect(selectBrief({ ...plan, basis: "revised" }, outbound, null, false)?.minutes_at_bmc).toBe(30);
  expect(selectBrief(null, outbound, null, false)).toBeNull();
});

test("turnaround status compares displayed UTC minutes, including across midnight", () => {
  const planned = "2026-12-02T00:00:00Z";
  expect(turnaroundTimingStatus("2026-12-01T23:59:59Z", planned)).toBe("Early");
  expect(turnaroundTimingStatus("2026-12-02T01:00:59+01:00", planned)).toBe("On time");
  expect(turnaroundTimingStatus("2026-12-02T00:01:00Z", planned)).toBe("Delayed");
  expect(turnaroundTimingStatus("2026-12-02T00:00:00", planned)).toBeNull();
  expect(turnaroundTimingStatus(null, planned)).toBeNull();
});

test("countdown uses the absolute instant, clamps at zero, never invents a zone", () => {
  const now = Date.parse("2026-03-08T12:27:28Z");
  expect(countdownText("2026-03-08T13:45:00+01:00", now)).toBe("17m 32s left");
  expect(countdownText("2026-03-08T12:27:28Z", now)).toBe("Go now");
  expect(countdownText("2026-03-08T12:27:28Z", now + 59_000)).toBe("Go now");
  expect(countdownText("2026-03-08T12:27:28Z", now + 60_000)).toBe("Time passed");
  expect(countdownText("2026-03-08T12:45:00", now)).toBeNull();
});

test("the transport countdown keeps a Go now flag from the leave instant onward", () => {
  const until = "2026-03-08T12:27:28Z";
  const leave = Date.parse(until);
  expect(countdownText(until, leave - 1, "transport")).toBe("0m 01s left");
  expect(countdownText(until, leave, "transport")).toBe("Go now");
  expect(countdownText(until, leave + 120_000, "transport")).toBe("Go now");
  expect(countdownText("2026-03-08T12:27:28", leave, "transport")).toBeNull();
});
