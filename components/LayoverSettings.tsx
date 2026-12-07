import * as DocumentPicker from "expo-document-picker";
import { ChevronRight, MapPin, Plus, Save, Trash2, Upload, Wallet } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Colors from "@/constants/Colors";
import {
  fetchDaggeldMealTimes, fetchDaggeldTables, fetchLayoverStations, saveDaggeldMealTimes,
  saveDaggeldStationMeals, saveLayoverStation, uploadDaggeldTable,
  type DaggeldPreview, type LayoverPoint, type LayoverStation, type RosterUploadFile,
} from "@/services/backendApi";

type PointDraft = { latitude: string; longitude: string };
type HotelDraft = PointDraft & { name: string; address: string; aliases: string };
const pointFields = [
  ["arrival_pickup", "Verified arrival pickup point"],
  ["departure_dropoff", "Verified departure drop-off point"],
  ["terminal_area", "Terminal-area fallback"],
] as const;
type PointField = typeof pointFields[number][0];
type StationDraft = Record<PointField, PointDraft> & {
  timezone: string; buffer: string; hotels: HotelDraft[];
};
const palette = Colors.light;

const pointDraft = (point?: LayoverPoint | null): PointDraft => ({
  latitude: point ? String(point.latitude) : "", longitude: point ? String(point.longitude) : "",
});

function stationDraft(station?: LayoverStation): StationDraft {
  return {
    timezone: station?.timezone ?? "", buffer: String(station?.report_buffer_minutes ?? 15),
    arrival_pickup: pointDraft(station?.arrival_pickup), departure_dropoff: pointDraft(station?.departure_dropoff),
    terminal_area: pointDraft(station?.terminal_area),
    hotels: station?.hotels.map(hotel => ({ ...pointDraft(hotel), name: hotel.name, address: hotel.address,
                                         aliases: hotel.aliases.join("\n") })) ?? [],
  };
}

function readPoint(point: PointDraft): LayoverPoint | null {
  const lat = point.latitude.trim(), lon = point.longitude.trim();
  if (!lat && !lon) return null;
  const latitude = Number(lat.replace(",", ".")), longitude = Number(lon.replace(",", "."));
  if (!lat || !lon || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw new Error("Enter both valid coordinates.");
  return { latitude, longitude };
}

function stationPayload(draft: StationDraft): LayoverStation {
  const reportBuffer = Number(draft.buffer);
  if (!draft.timezone.trim() || !draft.buffer.trim() || !Number.isInteger(reportBuffer) ||
      reportBuffer < 0 || reportBuffer > 180) throw new Error("Enter a time zone and a buffer from 0 to 180 minutes.");
  return {
    timezone: draft.timezone.trim(), report_buffer_minutes: reportBuffer,
    arrival_pickup: readPoint(draft.arrival_pickup), departure_dropoff: readPoint(draft.departure_dropoff),
    terminal_area: readPoint(draft.terminal_area), hotels: draft.hotels.map(hotel => {
      const location = readPoint(hotel);
      if (!location || !hotel.name.trim() || !hotel.address.trim()) throw new Error("Each hotel needs a name, address and pin.");
      return { ...location, name: hotel.name.trim(), address: hotel.address.trim(),
        aliases: hotel.aliases.split("\n").map(value => value.trim()).filter(Boolean) };
    }),
  };
}

export function LayoverSettings() {
  const [panel, setPanel] = useState<"location" | "rates" | null>(null);
  return <View style={styles.section}>
    <Text style={styles.title}>Layovers</Text>
    <Action label="Locations and report buffers" icon={MapPin} onPress={() => setPanel(panel === "location" ? null : "location")} />
    {panel === "location" && <LocationEditor />}
    <Action label="Daggeld rate tables" icon={Wallet} onPress={() => setPanel(panel === "rates" ? null : "rates")} />
    {panel === "rates" && <RatesEditor />}
  </View>;
}

function LocationEditor() {
  const [locations, setLocations] = useState<Record<string, LayoverStation> | null>(null);
  const [station, setStation] = useState("");
  const [isNew, setIsNew] = useState(false);
  const [draft, setDraft] = useState<StationDraft | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    fetchLayoverStations().then(value => { if (active) setLocations(value); })
      .catch(() => { if (active) setMessage("Locations unavailable"); });
    return () => { active = false; };
  }, []);

  const open = (code: string, value?: LayoverStation) => {
    setStation(code); setIsNew(!value); setDraft(stationDraft(value)); setMessage("");
  };
  async function save() {
    if (!draft) return;
    setBusy(true); setMessage("");
    try {
      if (!/^[A-Z]{3}$/.test(station)) throw new Error("Enter a three-letter station code.");
      if (isNew && locations?.[station]) throw new Error("This station already exists. Open its saved entry to edit it.");
      const saved = await saveLayoverStation(station, stationPayload(draft));
      setLocations(current => ({ ...current, [station]: saved }));
      setDraft(null);
      setMessage(`${station} locations saved`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save locations");
    } finally { setBusy(false); }
  }
  return <View style={styles.group}>
    {!locations && !message && <ActivityIndicator color={palette.tint} />}
    {locations && !draft && <>
      {Object.keys(locations).sort().map(code => <Action key={code} label={code} icon={ChevronRight} onPress={() => open(code, locations[code])} />)}
      <Action label="Add station" icon={Plus} onPress={() => open("")} />
    </>}
    {draft && <>
      {isNew ? <Field label="Station code" value={station} onChangeText={value => setStation(value.toUpperCase())} /> : <Text style={styles.heading}>{station}</Text>}
      <Field label="IANA time zone" value={draft.timezone} onChangeText={timezone => setDraft({ ...draft, timezone })} placeholder="Europe/Warsaw" />
      <Field label="Report buffer (minutes)" value={draft.buffer} onChangeText={buffer => setDraft({ ...draft, buffer })} />
      {pointFields.map(([key, label]) => <View key={key} style={styles.subsection}>
        <Text style={styles.heading}>{label}</Text>
        <PointInputs label={label} point={draft[key]} onChange={value => setDraft({ ...draft, [key]: value })} />
      </View>)}
      {draft.hotels.map((hotel, index) => {
        const update = (value: Partial<HotelDraft>) => setDraft({ ...draft,
          hotels: draft.hotels.map((item, position) => position === index ? { ...item, ...value } : item) });
        return <View style={styles.subsection} key={index}>
          <Text style={styles.heading}>Verified hotel {index + 1}</Text>
          <Field label="Hotel name" value={hotel.name} onChangeText={name => update({ name })} />
          <Field label="Hotel address" value={hotel.address} onChangeText={address => update({ address })} />
          <Field label="Hotel aliases (one per line)" value={hotel.aliases} multiline onChangeText={aliases => update({ aliases })} />
          <PointInputs label={`Hotel ${index + 1}`} point={hotel} onChange={update} />
          <Action label={`Remove hotel ${index + 1}`} icon={Trash2} disabled={busy}
            onPress={() => setDraft({ ...draft, hotels: draft.hotels.filter((_, position) => position !== index) })} />
        </View>;
      })}
      <Action label="Add verified hotel" icon={Plus} disabled={busy} onPress={() => setDraft({ ...draft,
        hotels: [...draft.hotels, { name: "", address: "", aliases: "", ...pointDraft() }] })} />
      <Action label={busy ? "Saving" : "Save locations"} icon={Save} disabled={busy} onPress={() => void save()} />
      <Action label="Cancel" disabled={busy} onPress={() => { setDraft(null); setMessage(""); }} />
    </>}
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.muted}>{message}</Text>}
  </View>;
}

function RatesEditor() {
  const [dates, setDates] = useState<string[] | null>(null);
  const [pending, setPending] = useState<{ file: RosterUploadFile; preview: DaggeldPreview } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    fetchDaggeldTables().then(value => { if (active) setDates(value.effective_dates); })
      .catch(() => { if (active) setMessage("Rate history unavailable"); });
    return () => { active = false; };
  }, []);
  async function preview() {
    setBusy(true); setMessage(""); setPending(null);
    try {
      const selected = await DocumentPicker.getDocumentAsync({ type: "application/pdf", copyToCacheDirectory: false });
      if (!selected.canceled) {
        const asset = selected.assets[0];
        setPending({ file: asset, preview: await uploadDaggeldTable(asset) });
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not preview the rate table"); }
    finally { setBusy(false); }
  }
  async function confirm() {
    if (!pending) return;
    setBusy(true); setMessage("");
    try {
      const result = await uploadDaggeldTable(pending.file, pending.preview);
      setDates(current => [...new Set([...(current ?? []), result.effective_from])].sort().reverse());
      setPending(null);
      setMessage(result.action === "unchanged" ? "Rate table unchanged" : "Rate table saved");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the rate table");
      setPending(null);
    } finally { setBusy(false); }
  }
  return <View style={styles.group}>
    {dates && <Text style={styles.muted}>{dates.length ? `Saved rate dates: ${dates.join(" · ")}` : "No rate tables imported"}</Text>}
    <Action label={busy ? "Working" : "Preview rate PDF"} icon={Upload} disabled={busy} onPress={() => void preview()} />
    {pending && <>
      <Text style={styles.heading}>{pending.preview.effective_from} · {pending.preview.station_count} stations</Text>
      {pending.preview.warnings.map(warning => <Text style={styles.muted} key={warning}>
        {warning === "duplicate_station_rows" ? "Identical duplicate station rows were merged."
          : warning === "saved_station_rates_retained" ? "Saved stations not listed in this PDF will be kept." : warning}
      </Text>)}
      <Text style={styles.muted}>{pending.preview.action === "replace" ? "A different table is already saved for this date."
        : pending.preview.action === "unchanged" ? "This table is already saved." : "Ready to import"}</Text>
      {pending.preview.action !== "unchanged" &&
        <Action label={pending.preview.action === "replace" ? "Replace same-date table" : "Confirm rate import"} icon={Save}
          disabled={busy} onPress={() => void confirm()} />}
      <Action label={pending.preview.action === "unchanged" ? "Done" : "Cancel preview"} disabled={busy} onPress={() => setPending(null)} />
    </>}
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.muted}>{message}</Text>}
    <MealEditor latestDate={dates?.[0]} />
  </View>;
}

function MealEditor({ latestDate }: { latestDate?: string }) {
  const [panel, setPanel] = useState<"times" | "rates" | null>(null);
  const [clocks, setClocks] = useState<{ lunch: string; dinner: string } | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [station, setStation] = useState("");
  const [lunch, setLunch] = useState("");
  const [dinner, setDinner] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => {
    if (panel !== "times") return;
    let active = true;
    fetchDaggeldMealTimes().then(value => { if (active) setClocks(value); })
      .catch(() => { if (active) setMessage("Meal times unavailable"); });
    return () => { active = false; };
  }, [panel]);

  async function save() {
    setBusy(true); setMessage("");
    try {
      if (panel === "times" && clocks) {
        setClocks(await saveDaggeldMealTimes({ lunch: clocks.lunch.trim(), dinner: clocks.dinner.trim() }));
        setMessage("Meal times saved");
      } else if (panel === "rates") {
        await saveDaggeldStationMeals((date ?? latestDate ?? "").trim(), station.trim().toUpperCase(), {
          lunch: lunch.trim().replace(",", "."), dinner: dinner.trim().replace(",", "."),
        });
        setMessage("Station meal rates saved");
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save meals"); }
    finally { setBusy(false); }
  }

  function toggle(next: "times" | "rates") {
    setMessage(""); setPanel(panel === next ? null : next);
  }

  return <>
    <Action label="Cash meal times" disabled={busy} onPress={() => toggle("times")} />
    {panel === "times" && clocks && <>
      <Field label="Lunch (local HH:mm)" value={clocks.lunch} onChangeText={value => setClocks({ ...clocks, lunch: value })} />
      <Field label="Dinner (local HH:mm)" value={clocks.dinner} onChangeText={value => setClocks({ ...clocks, dinner: value })} />
      <Action label="Save meal times" icon={Save} disabled={busy} onPress={() => void save()} />
    </>}
    <Action label="Station meal rates" disabled={busy || !latestDate} onPress={() => toggle("rates")} />
    {panel === "rates" && <>
      <Field label="Rate date (YYYY-MM-DD)" value={date ?? latestDate ?? ""} onChangeText={setDate} />
      <Field label="Station IATA code" value={station} onChangeText={setStation} />
      <Field label="Lunch amount" value={lunch} onChangeText={setLunch} />
      <Field label="Dinner amount" value={dinner} onChangeText={setDinner} />
      <Action label="Save station meal rates" icon={Save} disabled={busy || !station || !lunch || !dinner} onPress={() => void save()} />
    </>}
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.muted}>{message}</Text>}
  </>;
}

function Field({ label, value, onChangeText, placeholder, multiline }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder?: string; multiline?: boolean;
}) {
  return <View style={styles.field}>
    <Text style={styles.muted}>{label}</Text>
    <TextInput accessibilityLabel={label} style={styles.input} value={value} onChangeText={onChangeText}
      multiline={multiline} placeholder={placeholder} autoCapitalize="none" autoCorrect={false} />
  </View>;
}

function PointInputs({ label, point, onChange }: { label: string; point: PointDraft; onChange: (value: PointDraft) => void }) {
  return <View style={styles.fields}>
    <Field label={`${label} latitude`} value={point.latitude} onChangeText={latitude => onChange({ ...point, latitude })} />
    <Field label={`${label} longitude`} value={point.longitude} onChangeText={longitude => onChange({ ...point, longitude })} />
  </View>;
}

function Action({ label, icon: Icon, onPress, disabled }: {
  label: string; icon?: typeof MapPin; onPress: () => void; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[styles.action, disabled && { opacity: 0.6 }]}>
    {Icon && <Icon size={16} color={palette.tint} />}
    <Text style={styles.actionText}>{label}</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  section: { backgroundColor: palette.card, borderRadius: 8, borderWidth: 1, borderColor: palette.border, padding: 14, gap: 7 },
  title: { color: palette.text, fontSize: 17, fontWeight: "800" },
  group: { gap: 8, paddingVertical: 5 },
  subsection: { borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 8, gap: 6 },
  heading: { color: palette.text, fontSize: 14, fontWeight: "700" },
  muted: { color: palette.secondary, fontSize: 13, flexShrink: 1 },
  fields: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  field: { flex: 1, minWidth: 0, gap: 4 },
  input: { minHeight: 44, padding: 8, fontSize: 16, color: palette.text, backgroundColor: palette.background,
    borderRadius: 6, borderWidth: 1, borderColor: palette.border },
  action: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44 },
  actionText: { color: palette.tint, fontWeight: "700", flexShrink: 1 },
});
