import AsyncStorage from "@react-native-async-storage/async-storage";
import {clearHostedCache, cloudBuild, getHostedCache, setHostedCache} from "./hostedSession";

import type { NextSevenDaysSchedule } from "@/services/backendApi";

const SCHEDULE_CACHE_KEY = "flightLife.nextSevenDaysSchedule";
const AGENDA_CACHE_KEY = "flightLife.rosterAgenda.v1";
type Slot = "schedule" | "agenda";
const storageKey = (slot: Slot) => slot === "agenda" ? AGENDA_CACHE_KEY : SCHEDULE_CACHE_KEY;

export type CachedSchedule = {
  cachedAt: string;
  schedule: NextSevenDaysSchedule;
};

export const saveScheduleCache = async (
  schedule: NextSevenDaysSchedule,
  slot: Slot = "schedule",
): Promise<CachedSchedule> => {
  const cachedSchedule = {
    cachedAt: new Date().toISOString(),
    schedule,
  };
  if (cloudBuild()) setHostedCache(JSON.stringify(cachedSchedule), slot);
  else await AsyncStorage.setItem(storageKey(slot), JSON.stringify(cachedSchedule));
  return cachedSchedule;
};

export const loadScheduleCache = async (slot: Slot = "schedule"): Promise<CachedSchedule | null> => {
  try {
    const value = cloudBuild() ? getHostedCache(slot) : await AsyncStorage.getItem(storageKey(slot));
    if (!value) return null;
    const parsed = JSON.parse(value) as CachedSchedule;
    if (!parsed.schedule || !Array.isArray(parsed.schedule.days)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

export const clearScheduleCache = async (): Promise<void> => {
  if (cloudBuild()) return clearHostedCache();
  await AsyncStorage.multiRemove([SCHEDULE_CACHE_KEY, AGENDA_CACHE_KEY]);
};
