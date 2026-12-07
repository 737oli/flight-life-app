import { plannedDutyDurations } from "../dutyDetailPresentation";

const duty = {
  sequence: 1,
  start_at_utc: "2026-01-03T19:00:00Z",
  end_at_utc: "2026-01-04T01:10:00Z",
  check_in_airport: "AAA",
  check_out_airport: "BBB",
  flight_sequences: [1],
  reported_fdp_minutes: 339,
};

test("keeps the printed FDP separate from the planned duty span across midnight", () => {
  expect(plannedDutyDurations(duty)).toEqual({ fdp: "05:39", dp: "06:10" });
});

test("does not infer an FDP or produce a duration from an invalid duty window", () => {
  expect(plannedDutyDurations({
    ...duty, end_at_utc: duty.start_at_utc.replace("19:00", "18:00"), reported_fdp_minutes: null,
  })).toEqual({ fdp: null, dp: null });
  expect(plannedDutyDurations({ ...duty, end_at_utc: null }).dp).toBeNull();
});
