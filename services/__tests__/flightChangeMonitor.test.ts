import { fetchFlightOperations, type FlightOperationsResponse } from "../backendApi";
import { clearFlightChanges, currentNotice, monitorTick, readOperations, watchDetail } from "../flightChangeMonitor";
import AsyncStorage from "@react-native-async-storage/async-storage";

jest.mock("../backendApi", () => ({ fetchFlightOperations: jest.fn() }));
jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(async () => null), setItem: jest.fn(async () => {}), removeItem: jest.fn(async () => {})
}));
const fetchOps = jest.mocked(fetchFlightOperations);
const reply = (stand: string) => ({ flight_leg_id: 1, status:"ok", eligibility:"eligible",
  scheduled:{departure_date:"2030-01-02",departure_at:"2030-01-02T12:00Z"},
  live:{parking_position:stand}
} as FlightOperationsResponse);
beforeEach(async () => {
  jest.useFakeTimers().setSystemTime(new Date("2030-01-02T11:00Z"));
  await clearFlightChanges();
  jest.clearAllMocks();
});
afterEach(() => { jest.useRealTimers(); });
it("shares manual and monitor requests, throttles automatic reads, and skips background ticks", async () => {
  fetchOps.mockResolvedValue(reply("B24"));
  const close = watchDetail(1,"2030-01-02");
  const first = readOperations(1);
  expect(readOperations(1)).toBe(first);
  await first; close();
  await monitorTick(() => true);
  expect(fetchOps).toHaveBeenCalledTimes(1);
  jest.advanceTimersByTime(60000);
  await monitorTick(() => false);
  expect(fetchOps).toHaveBeenCalledTimes(1);
  fetchOps.mockResolvedValue(reply("B93"));
  await monitorTick(() => true);
  await readOperations(1,true);
  expect(fetchOps).toHaveBeenCalledTimes(2);
  expect(currentNotice()?.changes[0].after).toBe("B93");
});
it("a late response cannot re-create a baseline after reset", async () => {
  let resolve!: (data: FlightOperationsResponse) => void;
  fetchOps.mockImplementationOnce(() => new Promise(r => { resolve = r; }));
  watchDetail(1,"2030-01-02");
  const pending = readOperations(1);
  await clearFlightChanges();
  resolve(reply("B24")); await pending;
  expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  expect(currentNotice()).toBeNull();
});
