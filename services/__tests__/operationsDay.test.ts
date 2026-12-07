import type { ScheduleDay } from "../backendApi";
import { sameDayFlights } from "../operationsDay";

it("refreshes past and later departures on the Amsterdam date and excludes tomorrow", () => {
  const days = [{ date: "2030-07-14", flights: [
    { flight_leg_id: 1, departure_at_utc: "2030-07-13T23:45Z" },
    { flight_leg_id: 2, departure_at_utc: "2030-07-14T21:59Z" },
    { flight_leg_id: 3, departure_at_utc: "2030-07-14T22:00Z" },
    { flight_leg_id: 4, scheduled_departure_time: "1330" },
    { flight_leg_id: 5 },
  ] }] as ScheduleDay[];
  expect(sameDayFlights(days, Date.parse("2030-07-14T08:00Z")).map(({ flight }) => flight.flight_leg_id))
    .toEqual([1, 2, 4]);
});
