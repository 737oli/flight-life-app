import { fetchScheduleRange, type ScheduleResponse } from "./backendApi";
import { currentRosterRange } from "./decisionSchedule";
import { saveScheduleCache } from "./scheduleCache";

export async function syncRosterAgenda(seed: ScheduleResponse): Promise<ScheduleResponse> {
  const range = currentRosterRange(seed);
  const schedule = range ? await fetchScheduleRange(range) : seed;
  await saveScheduleCache(schedule, "agenda").catch(() => {});
  return schedule;
}
