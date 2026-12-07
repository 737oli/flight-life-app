import type { FlightOperationsResponse } from "./backendApi";
import { amsterdamIsoDate } from "./decisionSchedule";

function stillUpcoming(departure: number, now: number) {
  return Number.isFinite(departure) && departure >= now &&
    amsterdamIsoDate(new Date(departure)) === amsterdamIsoDate(new Date(now));
}

const fields = ["Stand", "Registration", "Type", "TOBT", "CTOT"] as const;
type Field = typeof fields[number];
type Values = Partial<Record<Field, string>>;
type Checked = { key: string; id: number; date: string; day: string; expires: number; number: string; route: string; zone?: string | null; seen: Values };
export type Notice = {record: Checked; changes: {field: Field; before?: string; after: string}[]};

export function formatFlightTimingDelta(before: string | undefined, after: string) {
  if (!before) return null;
  // Compare the displayed UTC minutes, not seconds that the popup does not show.
  const delta = Math.floor(Date.parse(after) / 60000) - Math.floor(Date.parse(before) / 60000);
  if (!Number.isFinite(delta) || delta === 0) return null;
  const minutes = Math.abs(delta);
  const duration = minutes < 60 ? `${minutes}'` :
    `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
  return { text: (delta < 0 ? "−" : "+") + duration, direction: delta < 0 ? "earlier" : "later" } as const;
}

function normalized(value: string | null | undefined, time: boolean) {
  if (!value?.trim()) return undefined;
  if (!time) return value.toUpperCase().replace(/[\s-]/g, "") || undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : undefined;
}

export class FlightChanges {
  private checked = new Map<string, Checked>();
  private latest = new Map<string, Values>();
  private pending = new Set<string>();
  notice: Notice | null = null;
  records() { return [...this.checked.values()]; }
  restore(rows: Checked[], now: number) {
    for (const r of rows) if (r?.seen && stillUpcoming(r.expires, now)) this.checked.set(r.key, r);
  }
  prune(now: number) {
    for (const r of this.checked.values()) if (!stillUpcoming(r.expires, now)) {
      this.checked.delete(r.key); this.latest.delete(r.key); this.pending.delete(r.key);
      if (this.notice?.record.key === r.key) this.notice = null;
    }
    this.advance();
  }
  observe(data: FlightOperationsResponse, now: number, openedDay?: string) {
    this.prune(now);
    const { scheduled: f, live } = data;
    const expires = Date.parse(f.departure_at ?? "");
    if (!live || data.status !== "ok" || data.eligibility !== "eligible" ||
        !stillUpcoming(expires, now)) return;
    const key = data.flight_leg_id + ":" + f.departure_date;
    const values: Values = {};
    const raw = [live.parking_position, live.aircraft_registration, live.aircraft_type, live.tobt, live.ctot];
    fields.forEach((field, i) => {
      const value = normalized(raw[i], i >= 3);
      if (value) values[field] = value;
    });
    if (!this.checked.has(key)) {
      if (openedDay) this.checked.set(key, {key, id:data.flight_leg_id, date:f.departure_date, day:openedDay,
        expires, number:f.flight_number, route:f.dep_airport + " → " + f.arr_airport, zone:f.departure_timezone, seen:values});
      return;
    }
    if (f.departure_timezone) this.checked.get(key)!.zone = f.departure_timezone;
    this.latest.set(key, {...this.latest.get(key), ...values});
    this.pending.add(key);
    this.advance();
  }
  private advance() {
    if (this.notice) return;
    for (const key of this.pending) {
      this.pending.delete(key);
      const record = this.checked.get(key)!;
      const latest = this.latest.get(key)!;
      const changes = fields.flatMap(field => latest[field] && latest[field] !== record.seen[field]
        ? [{field, before:record.seen[field], after:latest[field]!}] : []);
      if (changes.length) { this.notice = {record, changes}; return; }
    }
  }
  ack(notice: Notice) {
    if (notice !== this.notice) return;
    for (const c of notice.changes) notice.record.seen[c.field] = c.after;
    this.pending.add(notice.record.key);
    this.notice = null;
    this.advance();
  }
}
