import { countdownText, selectBrief, standChip, turnaroundDurationLabel, turnaroundTimingStatus } from "../turnaroundPresentation";
import type { AmsTurnaround } from "../backendApi";
import type { OperationAnnotation } from "../operationsSnapshotCache";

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
