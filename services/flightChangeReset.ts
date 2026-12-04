export const checkedStorageKey = "flightLife.checkedFlights.v1";
const listeners = new Set<() => void>();
export function onFlightChangeReset(fn: () => void) { listeners.add(fn); }
export function resetHostedFlightChanges() {
  localStorage.removeItem(checkedStorageKey);
  listeners.forEach(fn => fn());
}
