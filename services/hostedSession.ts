import { resetHostedFlightChanges } from "./flightChangeReset";

export const cloudBuild = () => process.env.EXPO_PUBLIC_FLIGHT_LIFE_CLOUD === "true";

export const SESSION_KEY = "flightLife.hosted.identity.v1";
const CACHE = "flightLife.hosted.planned.v1";
const AGENDA = "flightLife.hosted.agenda.v1";
const SESSION_TIMEOUT_MS = 60_000;
type CacheSlot = "schedule" | "agenda";
const cacheKey = (slot: CacheSlot) => slot === "agenda" ? AGENDA : CACHE;
const PENDING = "flightLife.hosted.logoutPending";
type Identity = { owner: string; dataset: "synthetic" | "roster" };
type Access = { mode: "checking" | "online" | "offline" | "locked"; identity?: Identity };
const initial: Access = {mode: "checking"};
let access: Access = initial;
let version = 0;
const listeners = new Set<() => void>();
export const getAccess = () => access;
export const getServerAccess = () => initial;
export const advisorAvailable = (state: Access) =>
  !cloudBuild() || (state.mode === "online" && state.identity?.dataset === "roster");
export function subscribeAccess(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
function publish(next: Access) {
  access = next;
  listeners.forEach(fn => fn());
}
function valid(value: unknown): value is Identity {
  const v = value as Partial<Identity> | null;
  return !!v && typeof v.owner === "string" && !!v.owner && (v.dataset === "synthetic" || v.dataset === "roster");
}
function previous(): Identity | null {
  try {
    const stored = JSON.parse(localStorage.getItem(SESSION_KEY) || "null");
    return valid(stored) ? stored : null;
  } catch { return null; }
}
function lock() {
  resetHostedFlightChanges();
  ++version;
  publish({mode: "locked"});
  clearHostedCache();
  localStorage.removeItem(SESSION_KEY);
  // The same Render origin previously supported a Pi-only frontend.
  localStorage.removeItem("flightLife.nextSevenDaysSchedule");
  localStorage.removeItem("flightLife.operationsSnapshots.v1");
}
export function getHostedCache(slot: CacheSlot = "schedule") {
  return access.identity && matches(access.identity, previous()) ? localStorage.getItem(cacheKey(slot)) : null;
}
function matches(a: Identity, b: Identity | null) {
  return b?.owner === a.owner && b.dataset === a.dataset;
}
export function setHostedCache(value: string, slot: CacheSlot = "schedule") {
  if (access.mode === "online" && access.identity && matches(access.identity, previous())) localStorage.setItem(cacheKey(slot), value);
}
export function clearHostedCache() {
  localStorage.removeItem(CACHE);
  localStorage.removeItem(AGENDA);
}

export function authRequest(path: "session" | "login" | "logout" | "request-reset" | "reset", body?: Record<string, string>, signal?: AbortSignal) {
  return globalThis.fetch("/api/auth/" + path, { method: body ? "POST" : "GET",
    credentials: "same-origin", cache: "no-store", redirect: "error", signal,
    ...(body && {headers: {"Content-Type": "application/json"}, body: JSON.stringify(body)}) });
}
async function finishLogout() {
  if (!localStorage.getItem(PENDING)) return true;
  try {
    if (!(await authRequest("logout", {})).ok) return false;
    localStorage.removeItem(PENDING);
    return true;
  } catch { return false; }
}
export async function signOut() {
  localStorage.setItem(PENDING, "1");
  lock();
  await finishLogout();
}
export async function signIn(email: string, password: string) {
  if (!await finishLogout()) throw Error("Cannot connect to sign in.");
  const response = await authRequest("login", {email, password});
  if (!response.ok) throw Error(response.status === 401 || response.status === 403 ?
    "Sign-in was not accepted." : "Sign-in is unavailable. Try again.");
  await checkSession();
  if (access.mode !== "online") throw Error("Session could not be verified.");
}
export async function checkSession() {
  const attempt = ++version;
  if (localStorage.getItem(PENDING)) {
    lock();
    await finishLogout();
    return;
  }
  const idOnDevice = previous();
  const offline = () => publish(idOnDevice ? {mode: "offline", identity: idOnDevice} : {mode: "locked"});
  if (globalThis.navigator?.onLine === false) {
    offline();
    return;
  }
  // Restore read-only access before waiting for a sleeping backend to revalidate.
  if (access.mode === "checking" && idOnDevice) offline();
  else if (access.identity && !matches(access.identity, idOnDevice)) {
    publish({mode: "checking"});
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), SESSION_TIMEOUT_MS);
  try {
    const result = await authRequest("session", undefined, controller.signal);
    if (attempt !== version) return;
    if (result.status === 401 || result.status === 403) { lock(); return; }
    if (!result.ok) throw Error("unavailable");
    const id = await result.json();
    if (attempt !== version) return;
    if (!valid(id)) { lock(); return; }
    if (!matches(id, previous())) { clearHostedCache(); resetHostedFlightChanges(); }
    localStorage.setItem(SESSION_KEY, JSON.stringify(id));
    publish({mode: "online", identity: id});
  } catch {
    if (attempt !== version) return;
    offline();
  } finally {
    clearTimeout(timeout);
  }
}
export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  if (!cloudBuild()) return init ? globalThis.fetch(url, init) : globalThis.fetch(url);
  if (!url.startsWith("/api/") || access.mode !== "online") throw Error("Session required.");
  const owner = access.identity!;
  let result: Response;
  try {
    result = await globalThis.fetch(url, {...init, credentials: "same-origin", cache: "no-store", redirect: "error"});
  } catch (error) {
    if (!init?.signal?.aborted && access.mode === "online" && matches(owner, previous())) {
      publish({mode: "offline", identity: owner});
    }
    throw error;
  }
  if (access.mode !== "online" || !matches(owner, previous())) throw Error("Session changed.");
  if (result.status === 401 || result.status === 403) lock();
  return result;
}
