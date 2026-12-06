import type { FlightOperationsResponse } from "../backendApi";
import { aircraftChips, aircraftTypeChanged, compactUtcTarget, departureTargetDelay, operationsBadge, previousArrivalPresentation } from "../flightOperationsPresentation";

const flight = { departure_at_utc: "2030-06-01T23:55:30Z" };

it("shows only hours and minutes, with a delay strictly beyond five minutes", () => {
  const now = Date.parse("2030-06-01T22:43:30Z");
  const scheduled = "2030-06-01T23:55:00Z";
  expect(previousArrivalPresentation("2030-06-02T02:00:00+02:00", scheduled, now))
    .toEqual({ remaining: "1h 17m left", status: "On time" });
  expect(previousArrivalPresentation("2030-06-02T00:00:01Z", scheduled, now)?.status).toBe("Delayed");
  expect(previousArrivalPresentation("2030-06-01T22:00:00Z", null, now))
    .toEqual({ remaining: "0m left", status: null });
  expect(previousArrivalPresentation("2030-06-02T00:00:00", scheduled, now)).toBeNull();
});

it("formats offset timestamps in compact UTC and does not invent a zone", () => {
  expect(compactUtcTarget("2030-06-02T02:01:30+02:00")).toBe("00:01Z");
  expect(compactUtcTarget("2030-06-02T02:01:30")).toBeNull();
});

it.each([
  ["TSAT", "2030-06-02T00:01:29Z", null],
  ["TSAT", "2030-06-02T02:01:30+02:00", "+1′"],
  ["CTOT", "2030-06-02T00:11:29Z", null],
  ["CTOT", "2030-06-02T00:11:30Z", "+1′"],
  ["CTOT", "2030-06-02T00:35:00Z", "+24′"],
  ["TSAT", null, null],
  ["TSAT", "2030-06-01T23:53:00Z", null],
] as const)("shows the %s delay only above the allowance: %s", (target, time, delta) => {
  expect(departureTargetDelay(target, time, flight, "2030-06-02T00:30:00Z")).toBe(delta);
});

it("does not infer slot delay without a trustworthy scheduled instant", () => {
  expect(departureTargetDelay("TSAT", "2030-06-02T00:35:00Z", null, "2030-06-01T23:55:30")).toBeNull();
});

it.each([
  ["2030-06-01T23:56:00Z", "+1′"],
  ["2030-06-02T00:00:00Z", "+5′"],
  ["2030-06-02T01:10:00Z", "+01:15"],
  ["2030-06-01T23:50:00Z", null],
  ["2030-06-02T01:55:00+02:00", null],
])("shows only late TOBT against the displayed roster minute: %s", (tobt, delta) => {
  expect(departureTargetDelay("TOBT", tobt, flight)).toBe(delta);
});

it("keeps cached TOBT comparable and never uses the provider departure estimate", () => {
  const snapshot = { source: "last_known", tobt: "2030-06-01T23:58:00Z",
    latest_departure: "2030-06-02T00:10:00Z", scheduled_departure: "2030-06-01T23:30:00Z" };
  expect(departureTargetDelay("TOBT", snapshot.tobt, flight, snapshot.scheduled_departure)).toBe("+3′");
});

it("omits missing TOBT and does not infer a comparison from timezone-less clocks", () => {
  expect(departureTargetDelay("TOBT", null, flight)).toBeNull();
  const time = "2030-06-01T23:58:00Z";
  expect(departureTargetDelay("TOBT", time, null, "2030-06-01T23:55:00")).toBeNull();
  expect(departureTargetDelay("TOBT", time, null, flight.departure_at_utc)).toBe("+3′");
});

it("distinguishes fresh operation data from cached, scheduled and unavailable data", () => {
  const live = { status: "ok", eligibility: "eligible" } as FlightOperationsResponse;
  const outage = { ...live, status: "live_unavailable" };
  expect(operationsBadge(live, "live", false)).toBe("Live");
  expect(operationsBadge(outage, "last_known", false)).toBe("Last known");
  expect(operationsBadge(outage, undefined, false)).toBe("Live unavailable");
  expect(operationsBadge(live, "live", true)).toBe("Live unavailable");
  expect(operationsBadge({ ...live, status: "scheduled_only", eligibility: "outside_window" }, undefined, false)).toBe("Scheduled");
  expect(operationsBadge(null, undefined, false)).toBeNull();
});

it.each([
  ["E90", "E75", true],
  ["E7W", "E190", true],
  ["E90", " e190 ", false],
  ["E7W", "E75L", false],
  ["295", "Embraer 195-E2", false],
  ["E90", null, false],
  [null, "E75", false],
])("flags comparable aircraft type mismatches: %s vs %s", (planned, assigned, changed) => {
  expect(aircraftTypeChanged(planned, assigned)).toBe(changed);
});

it("keeps the registration and matching type separate, highlighting only a changed type", () => {
  const registration = { label: "ZZ-ONE", tone: "neutral" };
  expect(aircraftChips("ZZ-ONE", "E90", "E190")).toEqual([registration, { label: "E90", tone: "neutral" }]);
  expect(aircraftChips("ZZ-ONE", "E75", "E190")).toEqual([registration, { label: "E75", tone: "warning" }]);
  expect(aircraftChips(null, "E75", null)).toEqual([null, { label: "E75", tone: "neutral" }]);
});
