import { dashboardDutyDays, dashboardDutyTimeline, hotelWeatherLabel, layoverArrivalDisplay, overnightStayAfter } from "../layoverPresentation";
import type { ScheduleDay } from "../backendApi";

test("does not imply clear weather if a forecast field is unavailable", () => {
  expect(hotelWeatherLabel(null)).toBeNull();
  expect(hotelWeatherLabel(61)).toBe("Rain");
  expect(hotelWeatherLabel(73)).toBe("Snow");
});

describe("Dashboard duty timeline", () => {
  const day = (date: string, kind: ScheduleDay["kind"] = "flight_duty"): ScheduleDay =>
    ({ date, kind, weekday: "Sat", duty: null, flights: [], hotel: null, taxis: [], warnings: [] });
  const hotel = {
    station: "TST", hotel_ref: "H1", hotel_name: "Example Hotel", timezone: "UTC",
    pickup_at: "2030-10-12T06:35:00Z",
  };
  const morning = { ...hotel, arrival_day: "2030-10-11", duty_sequence: 1 };
  const first = { ...day("2030-10-12"), layover_pickups: [morning], layover: hotel };
  const second = { ...day("2030-10-14"), layover: { ...hotel, hotel_ref: "H2" } };
  const third = day("2030-10-15");

  test("shows the morning stay, two duty dates, and their evening stays in order", () => {
    const timeline = dashboardDutyTimeline(dashboardDutyDays([
      day("2030-10-11", "missing_roster"), first, day("2030-10-13", "off_day"), second, third,
    ]));
    expect(timeline.flatMap(({ day, morningStay, eveningStay }) => [
      morningStay?.arrivalDay, day.date, eveningStay?.plan.hotel_ref,
    ].filter(Boolean))).toEqual(["2030-10-11", first.date, "H1", second.date, "H2"]);
  });

  test("counts non-flying duties and does not repeat the preceding hotel's stay", () => {
    const otherDuty = {
      ...day("2030-10-11", "other_duty"),
      layover_continuation: { ...hotel, arrival_day: morning.arrival_day },
    };
    const timeline = dashboardDutyTimeline(dashboardDutyDays([otherDuty, first, third]));
    expect(timeline.map(row => row.day.date)).toEqual([otherDuty.date, first.date]);
    expect(timeline[0].eveningStay?.arrivalDay).toBe(morning.arrival_day);
    expect(timeline[1].morningStay).toBeNull();
  });

  test("does not choose a morning hotel when there are conflicting pickup links", () => {
    const ambiguous = { ...first, layover_pickups: [morning, { ...morning, arrival_day: "2030-10-10" }] };
    expect(dashboardDutyTimeline([ambiguous])[0].morningStay).toBeNull();
  });

  test("shows yesterday's estimated arrival or planned off-duty time from the morning stay", () => {
    const withOffDuty = { ...morning, timezone: "Europe/Warsaw", off_duty_at: "2030-10-11T22:45:00Z" };
    const [row] = dashboardDutyTimeline([{ ...first, layover_pickups: [withOffDuty] }]);
    const plan = row.morningStay!.plan;
    expect(layoverArrivalDisplay(plan, null, "utc")).toEqual({
      label: "Planned off duty", time: "11 Oct 22:45Z", note: null,
    });
    expect(layoverArrivalDisplay(plan, {
      minutes: 24, eta_at: "2030-10-11T23:09:00Z", source: "tomtom_no_traffic",
    }, "local")).toEqual({
      label: "Hotel arrival", time: "12 Oct 01:09 LT", note: "Estimate without traffic",
    });
  });
});

test("both nights open the original stay, even when the arrival day is not displayed", () => {
  const plan = { station: "GDN", hotel_ref: "H2", hotel_name: "Example Hotel",
    hotel_phone: null, timezone: "UTC", pickup_at: "2030-10-12T06:35:00Z",
    report_at: null, off_duty_at: null };
  const arrival = { date: "2030-10-10", layover: plan } as ScheduleDay;
  const continuation = { ...plan, arrival_day: arrival.date };
  const stayover = { date: "2030-10-11", layover_continuation: continuation } as ScheduleDay;
  expect(overnightStayAfter(arrival)).toEqual({ arrivalDay: arrival.date, plan });
  expect(overnightStayAfter(stayover)).toEqual({ arrivalDay: arrival.date, plan: continuation });
  expect(overnightStayAfter({ date: "2030-10-12" } as ScheduleDay)).toBeNull();
});
