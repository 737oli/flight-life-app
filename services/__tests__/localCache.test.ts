import AsyncStorage from "@react-native-async-storage/async-storage";
import { beforeEach, describe, expect, it, jest } from "@jest/globals";

import { clearOperationSnapshots } from "@/services/operationsSnapshotCache";
import { clearScheduleCache, loadScheduleCache, saveScheduleCache } from "@/services/scheduleCache";
import type { ScheduleResponse } from "@/services/backendApi";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  removeItem: jest.fn(),
  multiRemove: jest.fn(),
  setItem: jest.fn(),
}));

const mockAsyncStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;

describe("local cache clearing", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("clears both planned schedule caches", async () => {
    await clearScheduleCache();

    expect(mockAsyncStorage.multiRemove).toHaveBeenCalledWith([
      "flightLife.nextSevenDaysSchedule", "flightLife.rosterAgenda.v1",
    ]);
  });

  it("saves and restores the full agenda without overwriting the dashboard snapshot", async () => {
    const agenda: ScheduleResponse = {
      status: "ok", generated_at: "2030-12-10T12:00:00Z",
      start_date: "2030-12-01", end_date: "2030-12-31", last_import: null, days: [],
    };
    const saved = await saveScheduleCache(agenda, "agenda");
    expect(mockAsyncStorage.setItem).toHaveBeenCalledWith("flightLife.rosterAgenda.v1", JSON.stringify(saved));
    mockAsyncStorage.getItem.mockResolvedValueOnce(JSON.stringify(saved));
    await expect(loadScheduleCache("agenda")).resolves.toEqual(saved);
    expect(mockAsyncStorage.getItem).toHaveBeenCalledWith("flightLife.rosterAgenda.v1");
  });

  it("clears cached operation snapshots", async () => {
    await clearOperationSnapshots();

    expect(mockAsyncStorage.removeItem).toHaveBeenCalledWith("flightLife.operationsSnapshots.v1");
  });
});
