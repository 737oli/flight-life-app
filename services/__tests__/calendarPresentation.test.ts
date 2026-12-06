import { groupDaysByWeek } from "../calendarPresentation";

test("groups roster days Monday to Sunday and labels them by ISO week number", () => {
  const days = ["2026-03-16", "2026-03-22", "2026-03-23"].map(date => ({ date }));
  expect(groupDaysByWeek(days)).toEqual([
    { key: "2026-03-16", label: "Week 12", days: days.slice(0, 2) },
    { key: "2026-03-23", label: "Week 13", days: days.slice(2) },
  ]);
});

test("handles ISO week 53 and a week 1 that begins in December", () => {
  expect(groupDaysByWeek([{ date: "2027-01-03" }, { date: "2025-01-01" }])
    .map(({ key, label }) => ({ key, label }))).toEqual([
    { key: "2026-12-28", label: "Week 53" },
    { key: "2024-12-30", label: "Week 1" },
  ]);
});

test("adds the published cycle week only to the matching calendar week", () => {
  const days = [{ date: "2026-03-18" }, { date: "2026-03-23" }];
  expect(groupDaysByWeek(days, { "2026-03-16": 3, "2026-03-24": 4 }).map(group => group.label))
    .toEqual(["Week 12 · Cycle week 3", "Week 13"]);
});
