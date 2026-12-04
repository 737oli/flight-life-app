import type { FlightOperationsResponse } from "./backendApi";

const fields = ["Stand", "Registration", "Type", "TOBT", "CTOT"] as const;
type Field = typeof fields[number];
type Values = Partial<Record<Field, string>>;
type Checked = { key: string; id: number; date: string; day: string; expires: number; number: string; route: string; seen: Values };
export type Notice = {record: Checked; changes: {field: Field; before?: string; after: string}[]};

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
    for (const r of rows) if (r?.seen && r.expires >= now && r.expires - now <= 90*60000) this.checked.set(r.key, r);
  }
  prune(now: number) {
    for (const r of this.checked.values()) if (r.expires < now || r.expires - now > 90*60000) {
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
        !Number.isFinite(expires) || expires < now || expires-now > 90*60000) return;
    const key = data.flight_leg_id + ":" + f.departure_date;
    const values: Values = {};
    const raw = [live.parking_position, live.aircraft_registration, live.aircraft_type, live.tobt, live.ctot];
    fields.forEach((field, i) => {
      const value = normalized(raw[i], i >= 3);
      if (value) values[field] = value;
    });
    if (!this.checked.has(key)) {
      if (openedDay) this.checked.set(key, {key, id:data.flight_leg_id, date:f.departure_date, day:openedDay,
        expires, number:f.flight_number, route:f.dep_airport + " → " + f.arr_airport, seen:values});
      return;
    }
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
