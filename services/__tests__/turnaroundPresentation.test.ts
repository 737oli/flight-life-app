import { countdownText, selectBrief, standChip, timingLabel } from "../turnaroundPresentation";
import type { AmsTurnaround } from "../backendApi";
import type { OperationAnnotation } from "../operationsSnapshotCache";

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
    provisional: false, on_blocks_source: "actual", departure_source: "tobt" };
  const outbound = { source: "live", turnaround: updated } as OperationAnnotation;
  expect(selectBrief(plan, outbound, null, false)).toEqual(updated);
  expect(selectBrief(plan, { ...outbound, source: "last_known" }, null, false)?.provisional).toBe(true);
  expect(selectBrief({ ...plan, basis: "revised" }, outbound, null, false)?.minutes_at_bmc).toBe(30);
  expect(selectBrief(null, outbound, null, false)).toBeNull();
});

test("countdown uses the absolute instant, clamps at zero, never invents a zone", () => {
  const now = Date.parse("2026-03-08T12:27:28Z");
  expect(countdownText("2026-03-08T13:45:00+01:00", now)).toBe("17m 32s left");
  expect(countdownText("2026-03-08T12:27:28Z", now)).toBe("Leave now");
  expect(countdownText("2026-03-08T12:20:00Z", now)).toBe("Leave time passed");
  expect(countdownText("2026-03-08T12:45:00", now)).toBeNull();
  expect(timingLabel("2026-03-08T13:45:00+01:00")).toBe("12:45 UTC");
});

test("the transport countdown keeps a Go now flag from the leave instant onward", () => {
  const until = "2026-03-08T12:27:28Z";
  const leave = Date.parse(until);
  expect(countdownText(until, leave - 1, "transport")).toBe("0m 01s left");
  expect(countdownText(until, leave, "transport")).toBe("Go now");
  expect(countdownText(until, leave + 120_000, "transport")).toBe("Go now");
  expect(countdownText("2026-03-08T12:27:28", leave, "transport")).toBeNull();
});
