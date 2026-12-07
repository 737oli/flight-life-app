import AsyncStorage from "@react-native-async-storage/async-storage";
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import type { TimeMode } from "./timeDisplay";

const key = "flightLife.timeDisplay";
const TimeDisplay = createContext<{
  mode: TimeMode; setMode: (mode: TimeMode) => void; reset: () => Promise<void>;
}>({ mode: "utc", setMode: () => {}, reset: async () => {} });

export function TimeDisplayProvider({ children }: { children: React.ReactNode }) {
  const [mode, update] = useState<TimeMode>("utc");
  const revised = useRef(false);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(key).then(value => {
      if (active && !revised.current && (value === "local" || value === "utc")) update(value);
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const setMode = useCallback((value: TimeMode) => {
    revised.current = true;
    update(value);
    writes.current = writes.current.catch(() => {}).then(() => AsyncStorage.setItem(key, value));
    void writes.current.catch(() => {});
  }, []);
  const reset = useCallback(() => {
    revised.current = true;
    update("utc");
    writes.current = writes.current.catch(() => {}).then(() => AsyncStorage.removeItem(key));
    return writes.current;
  }, []);
  return <TimeDisplay.Provider value={{ mode, setMode, reset }}>{children}</TimeDisplay.Provider>;
}

export const useTimeDisplay = () => useContext(TimeDisplay);
