import { useSyncExternalStore } from "react";
import { cloudBuild, getAccess, getServerAccess, subscribeAccess } from "./hostedSession";

export function useBackendOnline() {
  const access = useSyncExternalStore(subscribeAccess, getAccess, getServerAccess);
  return !cloudBuild() || access.mode === "online";
}
