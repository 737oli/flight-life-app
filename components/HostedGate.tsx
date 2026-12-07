import React, { PropsWithChildren, useEffect, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { LockKeyhole, LogIn, LogOut, RefreshCw } from "lucide-react-native";
import { authRequest, checkSession, getAccess, getServerAccess, SESSION_KEY, signIn, signOut, subscribeAccess } from "@/services/hostedSession";
import { CachedSchedule, loadScheduleCache } from "@/services/scheduleCache";
import Colors from "@/constants/Colors";
import { useTimeDisplay } from "@/services/TimeDisplayProvider";
import { displayTime, dutyClock, rosterClock } from "@/services/timeDisplay";

export default function HostedGate({children}: PropsWithChildren) {
  const access = useSyncExternalStore(subscribeAccess, getAccess, getServerAccess);
  const [resetToken, setToken] = useState("");
  useEffect(() => {
    const url = new URL(window.location.href);
    const token = url.searchParams.get("token");
    if (token) {
      setToken(token);
      url.searchParams.delete("token");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    const check = () => { void checkSession(); };
    const visible = () => { if (!document.hidden) check(); };
    const storage = (e: StorageEvent) => { if (e.key === SESSION_KEY || e.key === null) check(); };
    check();
    window.addEventListener("online", check);
    window.addEventListener("offline", check);
    window.addEventListener("storage", storage);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("online", check);
      window.removeEventListener("offline", check);
      window.removeEventListener("storage", storage);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  if (!resetToken && access.mode === "checking") return <View style={styles.page}><ActivityIndicator accessibilityLabel="Checking session" /></View>;
  if (resetToken || access.mode === "locked") return <SignIn token={resetToken} onReset={() => setToken("")}/>;
  return <View key={access.identity?.dataset} style={{flex:1}}>
    {access.identity?.dataset === "synthetic" && <Text style={styles.banner}>Test roster · synthetic data only</Text>}
    {access.mode === "offline" ? <OfflineSchedule/> : children}
  </View>;
}

function SignIn({token, onReset}: {token: string; onReset: () => void}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(resetEmail = false) {
    setBusy(true); setNotice("");
    try {
      if (token) {
        if (!(await authRequest("reset", {token, password})).ok) throw Error("Password could not be set. Request a new link.");
        await signOut(); onReset(); setNotice("Password set. Sign in to continue.");
      } else if (resetEmail) {
        if (!(await authRequest("request-reset", {email: email.trim()})).ok) throw Error("Cannot request a reset right now.");
        setNotice("Check your email for a password link.");
      } else await signIn(email.trim(), password);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Cannot reach Flight Life.");
    } finally { setPassword(""); setBusy(false); }
  }
  return <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
    <LockKeyhole color={Colors.light.tint} size={24}/>
    <Text style={styles.title}>{token ? "Set password" : "Flight Life"}</Text>
    {!token && <><Text>Owner email</Text><TextInput style={styles.input} accessibilityLabel="Owner email" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" value={email} onChangeText={setEmail}/></>}
    <Text>{token ? "New password" : "Password"}</Text>
    <TextInput style={styles.input} accessibilityLabel="Password" secureTextEntry autoComplete={token ? "new-password" : "current-password"} value={password} onChangeText={setPassword}/>
    <Pressable style={styles.action} accessibilityRole="button" disabled={busy || !password || (!token && !email)} onPress={() => void submit()}>
      <LogIn size={18} color={Colors.light.tint}/><Text>{token ? "Set password" : "Sign in"}</Text>
    </Pressable>
    {!token && <Pressable accessibilityRole="button" disabled={busy || !email} onPress={() => void submit(true)}><Text style={styles.link}>Set or reset password</Text></Pressable>}
    {busy && <ActivityIndicator/>}
    {!!notice && <Text accessibilityLiveRegion="polite">{notice}</Text>}
  </ScrollView>;
}

export function SignOutButton() {
  return <Pressable accessibilityRole="button" style={styles.action} onPress={() => void signOut()}><LogOut size={18} color={Colors.light.tint}/><Text>Sign out</Text></Pressable>;
}

function OfflineSchedule() {
  const { mode } = useTimeDisplay();
  const [cache, setCache] = useState<CachedSchedule | null>(null);
  useEffect(() => { void loadScheduleCache().then(setCache); }, []);
  return <ScrollView contentContainerStyle={styles.page}>
    <Text style={styles.title}>Planned schedule</Text>
    <Text>Offline · live operations unavailable</Text>
    {cache ? <>
      <Text>Last synced {displayTime(cache.cachedAt, mode, { device: true, day: true })}</Text>
      {cache.schedule.days.map(d => <View key={d.date} style={styles.day}>
        <Text style={styles.date}>{d.weekday} {d.date}</Text>
        <Text>{d.duty?.type ?? "No roster coverage"} {d.duty && `${dutyClock(d, "start", mode)} – ${dutyClock(d, "end", mode)}`}</Text>
        {d.flights.map(f => <Text key={f.sequence}>{f.flight_number} · {f.dep_airport} {rosterClock(f.departure_at_utc,
          f.scheduled_departure_time, mode, d.station_timezones?.[f.dep_airport], d.date)} → {f.arr_airport} {rosterClock(f.arrival_at_utc,
          f.scheduled_arrival_time, mode, d.station_timezones?.[f.arr_airport], d.date)}</Text>)}
      </View>)}
    </> : <Text>No schedule saved on this device.</Text>}
    <Pressable accessibilityRole="button" style={styles.action} onPress={() => void checkSession()}><RefreshCw size={18} color={Colors.light.tint}/><Text>Reconnect</Text></Pressable>
    <SignOutButton/>
  </ScrollView>;
}

const styles = StyleSheet.create({
  page: {padding: 24, paddingTop: 48, gap: 12, width: "100%", maxWidth: 520, alignSelf:"center"},
  title: {fontSize: 24, fontWeight:"700"},
  input: {borderWidth:1, borderColor:"#a5abb0", padding:12, borderRadius:6, backgroundColor:"#fff"},
  action: {flexDirection:"row", gap:8, alignItems:"center", minHeight:44},
  day: {borderBottomWidth:StyleSheet.hairlineWidth, borderColor:"#a5abb0", gap:4, paddingVertical:6},
  date: {fontWeight:"700"}, link: {color:Colors.light.tint, paddingVertical:8},
  banner: {backgroundColor:"#fff2ce", color:"#533900", padding:6, textAlign:"center"},
});
