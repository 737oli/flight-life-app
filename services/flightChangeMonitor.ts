import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetchFlightOperations } from "./backendApi";
import { FlightChanges, type Notice } from "./flightChanges";
import { checkedStorageKey as key, onFlightChangeReset } from "./flightChangeReset";
import { cloudBuild } from "./hostedSession";

let state = new FlightChanges();
let hydrated: Promise<void> | undefined;
let writes = Promise.resolve();
const requests = new Map<number, ReturnType<typeof fetchFlightOperations>>();
const attempts = new Map<number, number>();
const recent = new Map<number, ReturnType<typeof fetchFlightOperations>>();
const opened = new Map<number, {day: string}>();
const listeners = new Set<() => void>();
export function subscribeChanges(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export const currentNotice = () => state.notice;
function notify() { listeners.forEach(fn => fn()); }
let saved: string | undefined;
function publish() {
  const json = JSON.stringify(state.records());
  if (saved !== json) {
    saved = json;
    writes = writes.then(async () => {
      if (saved !== json) return;
      if (cloudBuild()) localStorage.setItem(key, json);
      else await AsyncStorage.setItem(key, json);
    }).catch(() => { saved = undefined; });
  }
  notify();
}
function hydrate() {
  const target = state;
  return hydrated ??= (async () => {
    const raw = cloudBuild() ? localStorage.getItem(key) : await AsyncStorage.getItem(key);
    if (target !== state || !raw) return;
    saved = raw;
    target.restore(JSON.parse(raw), Date.now());
  })().catch(() => {});
}
function reset() {
  state = new FlightChanges(); saved = undefined; hydrated = undefined;
  requests.clear(); attempts.clear(); recent.clear(); opened.clear(); notify();
}
onFlightChangeReset(reset);
export async function clearFlightChanges() {
  reset();
  writes = writes.then(async () => {
    if (cloudBuild()) localStorage.removeItem(key); else await AsyncStorage.removeItem(key);
  });
  await writes;
}
export function watchDetail(id: number, day: string) {
  const token = {day};
  opened.set(id, token);
  return () => { if (opened.get(id) === token) opened.delete(id); };
}
export function readOperations(id: number, automatic = false) {
  const pending = requests.get(id);
  if (pending) return pending;
  const cached = recent.get(id);
  if (automatic && cached && !due(id)) return cached;
  attempts.set(id, Date.now());
  const target = state;
  const result = Promise.all([fetchFlightOperations(id), hydrate()]).then(([data]) => {
    if (target === state && data.flight_leg_id === id) {
      target.observe(data, Date.now(), opened.get(id)?.day);
      publish();
    }
    return data;
  }).finally(() => { if (requests.get(id) === result) requests.delete(id); });
  requests.set(id, result);
  recent.set(id, result);
  return result;
}
export function due(id: number) { return Date.now() - (attempts.get(id) ?? 0) >= 60000; }
export async function monitorTick(active: () => boolean) {
  await hydrate();
  if (!active()) return;
  for (const id of recent.keys()) if (due(id)) { recent.delete(id); attempts.delete(id); }
  state.prune(Date.now());
  publish();
  for (const r of state.records()) if (due(r.id)) void readOperations(r.id).catch(() => {});
}
export function acknowledge(n: Notice) { state.ack(n); publish(); }
