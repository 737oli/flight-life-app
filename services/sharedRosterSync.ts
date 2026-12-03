import { useSyncExternalStore } from "react";

import {
  BackendApiError,
  getConfiguredBackendBaseUrl,
  normalizeBackendBaseUrl,
  refreshSharedRoster,
  SharedRosterRefresh,
} from "@/services/backendApi";

const INTERVAL_MS = 5 * 60 * 1000;
const idle = { revision: 0, pending: false, error: null as string | null };
type Snapshot = typeof idle;
type RefreshState = {
  snapshot: Snapshot;
  lastAttempt: number;
  request?: Promise<SharedRosterRefresh | null>;
};
const attempts = new Map<string, RefreshState>();
const listeners = new Set<() => void>();
let revision = 0;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

const publish = (state: RefreshState, snapshot: Snapshot) => {
  state.snapshot = snapshot;
  listeners.forEach((listener) => listener());
};

export const rosterSyncSnapshot = (baseUrl: string) =>
  attempts.get(normalizeBackendBaseUrl(baseUrl))?.snapshot ?? idle;

export const useRosterSyncStatus = (baseUrl: string) =>
  useSyncExternalStore(subscribe, () => rosterSyncSnapshot(baseUrl), () => idle);

export const useRosterRefreshRevision = () =>
  useSyncExternalStore(subscribe, () => revision, () => 0);

export const refreshRoster = async (
  options: { baseUrl?: string; manual?: boolean; now?: number } = {}
): Promise<SharedRosterRefresh | null> => {
  const baseUrl = normalizeBackendBaseUrl(options.baseUrl || await getConfiguredBackendBaseUrl());
  const now = options.now ?? Date.now();
  const state = attempts.get(baseUrl) ?? { snapshot: idle, lastAttempt: -Infinity };
  if (state.request) {
    return state.request;
  }
  if (!options.manual && now - state.lastAttempt < INTERVAL_MS) {
    return null;
  }

  attempts.set(baseUrl, state);
  state.lastAttempt = now;
  const request = (options.manual ? refreshSharedRoster(baseUrl, true) : refreshSharedRoster(baseUrl))
    .then((result) => {
      revision += 1;
      publish(state, { revision, pending: false, error: null });
      return result;
    })
    .catch((error: unknown) => {
      const previewOnly = error instanceof BackendApiError &&
        (error.errors.includes("first_import_confirmation_required") || error.errors.includes("shared_roster_preview_only") || error.status === 404);
      publish(state, {
        ...state.snapshot,
        pending: false,
        error: previewOnly && !options.manual
          ? null
          : error instanceof Error ? error.message : "Roster refresh failed.",
      });
      return null;
    })
    .finally(() => { state.request = undefined; });
  state.request = request;
  publish(state, { ...state.snapshot, pending: true });
  return request;
};
