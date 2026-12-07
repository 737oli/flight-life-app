import React, { useEffect, useState, useSyncExternalStore } from "react";
import { AppState, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { acknowledge, currentNotice, monitorTick, subscribeChanges } from "@/services/flightChangeMonitor";
import { fetchScheduleRange } from "@/services/backendApi";
import { formatFlightTimingDelta } from "@/services/flightChanges";
import type { FlightSelection } from "./FlightDetailModal";
import { SelectedFlightDetail } from "./SelectedFlightDetail";
import Colors from "@/constants/Colors";
import { useTimeDisplay } from "@/services/TimeDisplayProvider";
import { displayTime } from "@/services/timeDisplay";

function foreground() {
  return AppState.currentState !== "inactive" && AppState.currentState !== "background" &&
    (typeof document === "undefined" || !document.hidden);
}
export function FlightChangeAlerts() {
  const { mode } = useTimeDisplay();
  const notice = useSyncExternalStore(subscribeChanges, currentNotice, () => null);
  const [detail, setDetail] = useState<FlightSelection | null>(null);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    let mounted = true;
    const active = () => mounted && foreground();
    const tick = () => { if (active()) void monitorTick(active); };
    let timer: ReturnType<typeof setInterval> | undefined;
    const resume = () => {
      clearInterval(timer);
      if (active()) { tick(); timer = setInterval(tick, 5000); }
    };
    resume();
    const sub = AppState.addEventListener("change", resume);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", resume);
    return () => { mounted = false; clearInterval(timer); sub.remove();
      if (typeof document !== "undefined") document.removeEventListener("visibilitychange", resume); };
  }, []);
  useEffect(() => { setError(false); }, [notice]);
  async function viewFlight() {
    if (!notice || loading) return;
    setLoading(true);
    try {
      const { day: date, id } = notice.record;
      const schedule = await fetchScheduleRange({startDate:date, endDate:date});
      const day = schedule.days.find(d => d.date === date);
      const flight = day?.flights.find(f => f.flight_leg_id === id);
      if (currentNotice() !== notice) return;
      if (!day || !flight) throw Error();
      setDetail({day, flight});
      acknowledge(notice);
    } catch { setError(true); } finally { setLoading(false); }
  }
  return <>
    {detail && <SelectedFlightDetail {...detail} onClose={() => setDetail(null)} />}
    {notice && <Modal transparent visible onRequestClose={() => acknowledge(notice)} animationType="fade">
      <View style={s.overlay}><View style={s.box} accessibilityViewIsModal>
        <Text accessibilityRole="header" style={s.title}>Changes to {notice.record.number}</Text>
        <Text style={s.meta}>{notice.record.route} · {notice.record.date}</Text>
        {notice.changes.map(c => {
          const timed = c.field === "TOBT" || c.field === "CTOT";
          const delta = timed ? formatFlightTimingDelta(c.before, c.after) : null;
          const display = (value: string) => timed
            ? displayTime(value, mode, { zone: notice.record.zone, rosterDate: notice.record.date }) ?? value
            : value;
          const revision = (c.before ? display(c.before) + " → " : "Newly assigned ") + display(c.after);
          return <View key={c.field} style={s.row}>
            <Text style={s.label}>{c.field}</Text>
            <Text accessibilityLabel={delta ? `${revision}, ${delta.text.slice(1).replace("'", " minutes")} ${delta.direction}` : undefined}>
              {revision}{delta && <Text style={[s.delta, s[delta.direction]]}>{` (${delta.text})`}</Text>}
            </Text>
          </View>;
        })}
        {error && <Text>Flight detail unavailable. Try again.</Text>}
        <View style={s.actions}>
          <Pressable accessibilityRole="button" disabled={loading} onPress={viewFlight} style={s.button}><Text style={s.link}>{loading ? "Opening…" : "View flight"}</Text></Pressable>
          <Pressable accessibilityRole="button" onPress={() => acknowledge(notice)} style={[s.button,s.primary]}><Text style={s.white}>Got it</Text></Pressable>
        </View>
      </View></View>
    </Modal>}
  </>;
}
const s = StyleSheet.create({
  overlay:{flex:1,justifyContent:"center",alignItems:"center",padding:20,backgroundColor:"rgba(0,0,0,.4)"},
  box:{width:"100%",maxWidth:400,backgroundColor:"white",padding:20,borderRadius:8,gap:10},
  title:{fontSize:21,fontWeight:"700"}, meta:{color:"#56616a"}, row:{borderTopWidth:1,borderColor:"#ddd",paddingTop:8,gap:3},
  delta:{fontWeight:"700"}, earlier:{color:"#166534"}, later:{color:"#b91c1c"},
  label:{fontWeight:"600"}, actions:{flexDirection:"row",justifyContent:"flex-end",gap:8},button:{padding:12,borderRadius:6},
  primary:{backgroundColor:Colors.light.tint},link:{color:Colors.light.tint,fontWeight:"600"},white:{color:"white",fontWeight:"600"}
});
