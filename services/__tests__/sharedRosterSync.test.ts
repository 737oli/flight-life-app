import { beforeEach, expect, it, jest } from "@jest/globals";

import type { SharedRosterRefresh } from "@/services/backendApi";
import { refreshSharedRoster } from "@/services/backendApi";
import { refreshRoster, rosterSyncSnapshot } from "@/services/sharedRosterSync";

jest.mock("@/services/backendApi", () => ({
  ...jest.requireActual<object>("@/services/backendApi"),
  getConfiguredBackendBaseUrl: jest.fn(async () => "http://default.example"),
  normalizeBackendBaseUrl: (url: string) => url.replace(/\/$/, ""),
  refreshSharedRoster: jest.fn(),
}));

const request = jest.mocked(refreshSharedRoster);
const success: SharedRosterRefresh = {
  status: "ok",
  changed_dates: 1,
  last_successful_refresh: "2026-10-19T10:00:00Z",
};

beforeEach(() => {
  request.mockReset();
  request.mockResolvedValue(success);
});

it("joins an in-flight automatic refresh and throttles subsequent foreground checks", async () => {
  const url = "http://join.example";
  let finish: (value: SharedRosterRefresh) => void = () => undefined;
  request.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));

  const automatic = refreshRoster({ baseUrl: url, now: 1000 });
  const manual = refreshRoster({ baseUrl: url, manual: true, now: 1001 });
  expect(request).toHaveBeenCalledTimes(1);
  finish(success);
  await expect(Promise.all([automatic, manual])).resolves.toEqual([success, success]);
  await expect(refreshRoster({ baseUrl: url, now: 1100 })).resolves.toBeNull();
  expect(rosterSyncSnapshot(url).revision).toBeGreaterThan(0);

  await refreshRoster({ baseUrl: url, manual: true, now: 1200 });
  expect(request).toHaveBeenCalledTimes(2);
  await refreshRoster({ baseUrl: url, now: 301200 });
  expect(request).toHaveBeenCalledTimes(3);
});

it("keeps the previous revision on failure and permits a manual retry", async () => {
  const url = "http://recovery.example";
  await refreshRoster({ baseUrl: url, now: 1000 });
  const saved = rosterSyncSnapshot(url);
  request.mockRejectedValueOnce(new Error("Request timed out"));
  await expect(refreshRoster({ baseUrl: url, manual: true, now: 1100 })).resolves.toBeNull();
  expect(rosterSyncSnapshot(url)).toMatchObject({
    revision: saved.revision,
    error: "Request timed out",
  });
  await expect(refreshRoster({ baseUrl: url, manual: true, now: 1200 })).resolves.toEqual(success);
  expect(rosterSyncSnapshot(url)).toMatchObject({ error: null, pending: false });
});
