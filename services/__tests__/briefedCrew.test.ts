import { crewRoleIcon, groupCrew, watchCrew } from "../briefedCrew";

test("closing the first leg discards its late response", async () => {
  let finish!: (value: string) => void;
  const first = new Promise<string>(resolve => { finish = resolve; });
  const display = jest.fn();
  const close = watchCrew(first, display, display);
  close();
  watchCrew(Promise.resolve("Second leg"), display, display);
  finish("First leg");
  await first;
  expect(display.mock.calls).toEqual([["Second leg"]]);
});

test("groups all printed roles without sorting people or roles", () => {
  expect(groupCrew([{ role: "CA", name: "One" }, { role: "FO", name: "Two" },
    { role: "CA", name: "Three" }])).toEqual([["CA", ["One", "Three"]], ["FO", ["Two"]]]);
});

test.each([
  ["Captain", "pilot"], [" f/o ", "pilot"], ["First Officer", "pilot"],
  ["Purser", "purser"], ["CA", "cabin"], ["Cabin Crew", "cabin"], ["Observer", "other"],
])("selects a crew icon for %s without changing the printed role label", (role, icon) => {
  expect(crewRoleIcon(role)).toBe(icon);
});
