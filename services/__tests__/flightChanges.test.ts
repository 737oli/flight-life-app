import { FlightChanges, formatFlightTimingDelta } from "../flightChanges";
import type { FlightOperationsResponse } from "../backendApi";

const now = Date.parse("2030-01-02T11:00Z");
it.each([
  ["2030-01-02T12:00Z", "2030-01-02T12:59Z", { text: "+59'", direction: "later" }],
  ["2030-01-02T12:00Z", "2030-01-02T11:00Z", { text: "−01:00", direction: "earlier" }],
  ["2030-01-02T23:55Z", "2030-01-03T02:20Z", { text: "+02:25", direction: "later" }],
  ["2030-01-02T12:15Z", "2030-01-02T13:05+01:00", { text: "−10'", direction: "earlier" }],
  [undefined, "2030-01-02T12:15Z", null],
  ["2030-01-02T12:15:05Z", "2030-01-02T12:15:55Z", null],
])("formats a timing revision from %s to %s", (before, after, expected) => {
  expect(formatFlightTimingDelta(before, after)).toEqual(expected);
});

function ops(id: number, live: object, status = "ok") {
  return { flight_leg_id: id, eligibility: "eligible", status,
    scheduled: { flight_number: "ZZ901", departure_date: "2030-01-02", departure_at: "2030-01-02T12:00Z",
      dep_airport: "AAA", arr_airport: "BBB" }, live } as FlightOperationsResponse;
}
it("only watches checked flights, freezes each notice and acknowledges exactly the displayed values", () => {
  const s = new FlightChanges();
  const read = (id: number, fields: object, opened = false) => s.observe(ops(id, fields), now, opened ? "2030-01-02" : undefined);
  read(1, {parking_position:"B24"});
  expect(s.records()).toHaveLength(0);
  read(1, {parking_position:"B-24", aircraft_registration:"PH-XYZ", tobt:"2030-01-02T12:00Z"}, true);
  read(1, {parking_position:"b24", aircraft_registration:"ph xyz", tobt:"2030-01-02T13:00+01:00"});
  expect(s.notice).toBeNull();
  read(1, {parking_position:"B93", ctot:"2030-01-02T12:15Z"});
  const first = s.notice!;
  expect(first.changes.map(c => c.field)).toEqual(["Stand","CTOT"]);
  read(2, {}, true);
  read(2, {aircraft_type:"E90"});
  read(1, {parking_position:"C12"});
  expect(s.notice).toBe(first);
  s.ack(first);
  expect(s.notice?.record.id).toBe(2);
  s.ack(s.notice!);
  expect(s.notice?.changes).toEqual([{field:"Stand", before:"B93", after:"C12"}]);
  s.ack(s.notice!);
  read(1, {parking_position:"C12"});
  expect(s.notice).toBeNull();
});
it("restores acknowledged values but ignores missing, unavailable and expired observations", () => {
  const s = new FlightChanges();
  s.observe(ops(1, {}, "live_unavailable"), now, "2030-01-02");
  expect(s.records()).toHaveLength(0);
  s.observe(ops(1, {aircraft_type:"E90"}), now, "2030-01-02");
  const restored = new FlightChanges();
  restored.restore(JSON.parse(JSON.stringify(s.records())), now);
  restored.observe(ops(1, {}), now);
  restored.observe(ops(1, {aircraft_type:"295"}, "live_unavailable"), now);
  expect(restored.notice).toBeNull();
  restored.observe(ops(1, {aircraft_type:"295"}), now);
  expect(restored.notice?.changes[0].before).toBe("E90");
  restored.prune(now + 61*60000);
  expect(restored.notice).toBeNull();
  expect(restored.records()).toHaveLength(0);
});

it("tracks a checked flight earlier on its departure day, but not the night before or after departure", () => {
  const changes = new FlightChanges();
  const read = (stand: string, at: string) => changes.observe(ops(1, { parking_position: stand }), Date.parse(at), "2030-01-02");
  read("B24", "2030-01-01T22:59Z");
  expect(changes.records()).toHaveLength(0);
  read("B24", "2030-01-01T23:00Z");
  read("B93", "2030-01-02T06:00Z");
  expect(changes.notice?.changes[0].after).toBe("B93");
  read("C12", "2030-01-02T12:01Z");
  expect(changes.notice).toBeNull();
  expect(changes.records()).toHaveLength(0);
});
