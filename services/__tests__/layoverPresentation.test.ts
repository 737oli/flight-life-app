import { hotelWeatherLabel, layoverClock, pickupsBeforeFlight } from "../layoverPresentation";
import type { ScheduleDay } from "../backendApi";

test("labels the hotel-local pickup day across midnight and keeps UTC explicit", () => {
  expect(layoverClock("2026-12-07T23:35:00Z", "Europe/Warsaw", true)).toBe("Tue 00:35");
  expect(layoverClock("2026-12-07T23:35:00Z", "UTC", true)).toBe("Mon 23:35Z");
  expect(layoverClock("2026-12-07T23:35:00", "Europe/Warsaw")).toBeNull();
  expect(layoverClock("2026-10-25T00:30:00Z", "Europe/Warsaw")).toBe("02:30");
  expect(layoverClock("2026-10-25T01:30:00Z", "Europe/Warsaw")).toBe("02:30");
});

test("puts a cached pickup above its matching duty, not other flights that day", () => {
  const pickup = { arrival_day: "2030-10-10", duty_sequence: 2, pickup_at: "2030-10-12T06:35:00Z" };
  const day = {
    flights: [{ sequence: 1 }, { sequence: 2 }, { sequence: 3 }],
    duties: [{ sequence: 1, flight_sequences: [1] }, { sequence: 2, flight_sequences: [2, 3] }],
    layover_pickups: [pickup],
  } as ScheduleDay;
  expect(pickupsBeforeFlight(day, 1)).toEqual([]);
  expect(pickupsBeforeFlight(day, 2)).toEqual([pickup]);
  expect(pickupsBeforeFlight(day, 3)).toEqual([]);
});

test("does not imply clear weather if a forecast field is unavailable", () => {
  expect(hotelWeatherLabel(null)).toBeNull();
  expect(hotelWeatherLabel(61)).toBe("Rain");
  expect(hotelWeatherLabel(73)).toBe("Snow");
});
