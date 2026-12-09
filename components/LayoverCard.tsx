import { BedDouble, CarFront, ChevronRight, Clock, CloudSun, MapPin, Phone, RefreshCw, Wallet, X } from "lucide-react-native";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Image, Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Colors from "@/constants/Colors";
import { fetchLayover, type LayoverDetail, type LayoverPreview } from "@/services/backendApi";
import { formatDisplayDate } from "@/services/decisionPresentation";
import { hotelWeatherLabel, layoverArrivalDisplay, type OvernightStay } from "@/services/layoverPresentation";
import { useTimeDisplay } from "@/services/TimeDisplayProvider";
import { useBackendOnline } from "@/services/useBackendOnline";
import { displayTime } from "@/services/timeDisplay";
import { styles as dashboard } from "./flightDashboardStyles";
import { DaggeldDetail, daggeldEuroTotal } from "./DaggeldDetail";

const palette = Colors.light;

function HotelCallTitle({ name, phone }: { name: string; phone: string }) {
  const title = name.trim();
  const split = title.search(/\S*$/);
  const prefix = title.slice(0, split);
  const lastWord = title.slice(split);
  const icon = <Phone color={palette.tint} size={dashboard.modalTitle.fontSize} />;

  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Call hotel: ${name}`}
      style={styles.hotelCallTitle}
      onPress={() => { void Linking.openURL(`tel:${phone}`).catch(() => {}); }}>
      <Text style={dashboard.modalTitle}>
        {prefix}
        {Platform.OS === "web" ? (
          <span style={{ whiteSpace: "nowrap" }}>
            {lastWord}{"\u00a0"}
            <span aria-hidden style={{ display: "inline-flex", verticalAlign: "middle" }}>{icon}</span>
          </span>
        ) : <Text>{lastWord}{"\u00a0"}{icon}</Text>}
      </Text>
    </Pressable>
  );
}

export function LayoverReference({ plan, onPress, style }: {
  plan: LayoverPreview; onPress: () => void; style?: StyleProp<ViewStyle>;
}) {
  const { mode } = useTimeDisplay();
  const pickup = plan.show_pickup === false ? null : displayTime(plan.pickup_at, mode, { zone: plan.timezone, day: true });
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`Open ${plan.station} layover`}
      style={[styles.reference, style]} onPress={onPress}>
      <BedDouble color={palette.tint} size={19} />
      <View style={styles.grow}>
        <Text style={styles.eyebrow}>Overnight · {plan.station}</Text>
        <Text style={styles.strong}>{plan.hotel_name ?? `Hotel ${plan.hotel_ref}`}</Text>
        {pickup && <Text style={styles.muted}>Pickup {pickup}</Text>}
      </View>
      <ChevronRight color={palette.tint} size={17} />
    </Pressable>
  );
}

export function LayoverModal({ stay, onClose }: { stay: OvernightStay; onClose: () => void }) {
  const { mode } = useTimeDisplay();
  const { arrivalDay } = stay;
  const online = useBackendOnline();
  const [fetchedDetail, setDetail] = useState<LayoverDetail | null>(null);
  const detail = online ? fetchedDetail : null;
  const [error, setError] = useState(false);
  const [revision, retry] = useState(0);
  const [showDaggeld, setShowDaggeld] = useState(false);
  useEffect(() => {
    if (!online) {
      setDetail(null);
      setShowDaggeld(false);
      return;
    }
    setError(false);
    let active = true;
    fetchLayover(arrivalDay).then(result => { if (active) setDetail(result); })
      .catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [arrivalDay, revision, online]);

  const plan = detail ?? stay.plan;
  const { timezone } = plan;
  const pickup = displayTime(plan.pickup_at, mode, { zone: timezone, day: true });
  const arrival = layoverArrivalDisplay(plan, detail?.to_hotel ?? null, mode);
  const alcoholCutoff = displayTime(detail?.alcohol_cutoff_at, mode, { zone: timezone, day: true });
  const location = detail?.hotel_location;
  const euroTotal = daggeldEuroTotal(detail?.daggeld ?? null);
  const backToHotel = () => setShowDaggeld(false);
  const address = location?.address ?? null;
  const phone = plan.hotel_phone?.replace(/[^+\d]/g, "");
  const hotelName = plan.hotel_name ?? `Hotel ${plan.hotel_ref}`;
  const reload = () => { setError(false); setDetail(null); retry(n => n + 1); };
  const mapUrl = location
    ? `https://maps.apple.com/?ll=${location.latitude},${location.longitude}&q=${encodeURIComponent(plan.hotel_name ?? address ?? plan.station)}`
    : plan.hotel_name ? `https://maps.apple.com/?q=${encodeURIComponent(`${plan.hotel_name} ${plan.station}`)}` : null;
  return (
    <Modal animationType="slide" onRequestClose={showDaggeld ? backToHotel : onClose} presentationStyle="pageSheet" visible>
      <SafeAreaView style={dashboard.modalContainer}>
        {showDaggeld && detail && <DaggeldDetail detail={detail} arrivalDay={arrivalDay} onBack={backToHotel} />}
        <View style={showDaggeld ? styles.hidden : styles.grow}>
        <View style={[dashboard.modalHeader, dashboard.flightModalHeader]}>
          <View style={dashboard.modalTitleGroup}>
            <Text style={styles.eyebrow}>Overnight · {plan.station}</Text>
            {phone && /^\+?\d{5,20}$/.test(phone) ? (
              <HotelCallTitle name={hotelName} phone={phone} />
            ) : (
              <Text accessibilityRole="header" style={dashboard.modalTitle}>{hotelName}</Text>
            )}
            <Text style={dashboard.modalSubtitle}>{formatDisplayDate(arrivalDay)}</Text>
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel="Close layover details" onPress={onClose} style={styles.button}>
            <X color={palette.text} size={22} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.keyTimes}>
            <View style={styles.grow}>
              <Text style={styles.muted}>{arrival.label}</Text>
              <Text style={styles.keyTime}>{arrival.time ?? "—"}</Text>
              {arrival.note && <Text style={styles.muted}>{arrival.note}</Text>}
            </View>
            <View style={[styles.grow, styles.divided]}><Text style={styles.muted}>Hotel pickup</Text><Text style={styles.pickupTime}>{pickup ?? "—"}</Text></View>
          </View>

          {!online ? <Text style={styles.muted}>Taxi, weather and daggeld details require a connection</Text> : !detail && (error ? (
            <View style={styles.line}>
              <Text style={styles.muted}>Layover details unavailable</Text>
              <Pressable accessibilityRole="button" style={styles.button}
                onPress={reload}><Text style={styles.link}>Retry</Text></Pressable>
            </View>
          ) : <ActivityIndicator accessibilityLabel="Loading layover details" color={palette.tint} />)}

          <View style={styles.section}>
            <View style={styles.line}>
              <CarFront color={palette.tint} size={17} />
              <Text style={styles.heading}>Crew taxi</Text>
              {(detail?.to_hotel || detail?.to_airport) && <Text style={styles.estimateBadge}>
                {detail.to_hotel?.point_confidence === "terminal_area" || detail.to_airport?.point_confidence === "terminal_area"
                  ? "Terminal estimate" : "Estimated"}
              </Text>}
              <View style={styles.grow} />
              {detail && <Pressable accessibilityRole="button" accessibilityLabel="Refresh layover estimates" onPress={reload} style={styles.button}>
                <RefreshCw color={palette.tint} size={16} />
              </Pressable>}
            </View>
            <TaxiRow title={`${plan.station} → Hotel`}
              basis={detail?.to_hotel?.source === "tomtom_no_traffic" ? "Estimate without traffic" : "At planned off duty time"}
              taxi={detail?.to_hotel ?? null} loading={!detail && !error} />
            <TaxiRow title={`Hotel → ${plan.station}`} basis="At roster pickup time"
              taxi={detail?.to_airport ?? null} loading={!detail && !error} />
          </View>
          {detail && (
            <>
              {mapUrl && (
                <View style={styles.section}>
                  <View style={styles.line}>
                    <Text style={[styles.muted, styles.grow]}>{address ?? plan.hotel_name}</Text>
                    <Pressable accessibilityRole="link" style={styles.button} onPress={() => { void Linking.openURL(mapUrl).catch(() => {}); }}>
                      <MapPin color={palette.tint} size={15} /><Text style={styles.link}>{location ? "Open in Maps" : "Search Maps"}</Text>
                    </Pressable>
                  </View>
                  {detail.hotel_lookup_status === "unclear" && <Text style={styles.muted}>Hotel match unclear. Add a verified pin in Settings.</Text>}
                  {location?.map_id === "gdansk-mercure" ? (
                    <View style={styles.map}>
                      <Image accessibilityLabel="Map showing Gdańsk Airport and the Mercure hotel"
                        resizeMode="cover" source={require("./gdansk-layover-map.png")} style={styles.mapImage} />
                      <Text style={styles.credit}>© <Text accessibilityRole="link" onPress={() => { void Linking.openURL("https://www.openstreetmap.org/copyright").catch(() => {}); }}>OpenStreetMap contributors</Text> · OpenFreeMap</Text>
                    </View>
                  ) : location && Math.abs(location.latitude) < 85 && Platform.OS === "web" ? (
                    <View style={styles.map}>
                      <iframe title={`Map of ${hotelName}`} src={hotelMapUrl(location.latitude, location.longitude)}
                        loading="lazy" referrerPolicy="no-referrer" style={{ width: "100%", height: "100%", border: 0 }} />
                    </View>
                  ) : location && detail.location_confidence === "matched" ? (
                    <Text style={styles.muted}>Location data © OpenStreetMap contributors</Text>
                  ) : null}
                </View>
              )}
              <View style={styles.section}>
                <View style={styles.line}><CloudSun color={palette.tint} size={17} /><Text style={styles.heading}>Hotel weather</Text></View>
                {detail.weather.arrival || detail.weather.pickup ? (
                  <View style={styles.line}>
                    {(["arrival", "pickup"] as const).map(slot => {
                      const weather = detail.weather[slot];
                      const condition = weather ? hotelWeatherLabel(weather.weather_code) : null;
                      return <View style={styles.grow} key={slot}>
                        <Text style={styles.muted}>{slot === "arrival" ? "Around hotel arrival" : "At pickup"}</Text>
                        <Text style={styles.strong}>{[
                          weather?.temperature_c != null ? `${Math.round(weather.temperature_c)}°C` : null, condition,
                        ].filter(Boolean).join(" · ") || "—"}</Text>
                        {weather?.wind_gusts_kmh != null && weather.wind_gusts_kmh >= 40 &&
                          <Text style={styles.muted}>Gusts {Math.round(weather.wind_gusts_kmh)} km/h</Text>}
                        {weather?.fetched_at && <Text style={styles.muted}>Updated {displayTime(weather.fetched_at, mode, { device: true, day: true })}</Text>}
                      </View>;
                    })}
                  </View>
                ) : <Text style={styles.muted}>Forecast unavailable</Text>}
                {detail.weather.arrival?.source === "open-meteo" || detail.weather.pickup?.source === "open-meteo"
                  ? <Text style={styles.muted}>Open-Meteo forecast</Text> : null}
              </View>
              <View style={styles.section}>
                <Pressable accessibilityRole="button" accessibilityLabel={`Open daggeld details, ${euroTotal ?? "euro total unavailable"}`}
                  style={styles.daggeld} onPress={() => setShowDaggeld(true)}>
                  <Wallet color={palette.tint} size={17} />
                  <Text style={[styles.heading, styles.grow]}>Daggeld</Text>
                  <Text style={styles.heading}>{euroTotal ?? "—"}</Text>
                  <ChevronRight color={palette.tint} size={17} />
                </Pressable>
              </View>
            </>
          )}
          {detail && (
            <View style={styles.section}>
              <View style={styles.line}>
                <Clock color={palette.tint} size={17} />
                <Text style={[styles.heading, styles.grow]}>Alcohol cutoff</Text>
                <Text style={styles.strong}>{alcoholCutoff ?? "Unavailable"}</Text>
              </View>
              {alcoholCutoff && <Text style={styles.muted}>
                10h before planned check-in
              </Text>}
            </View>
          )}
        </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function hotelMapUrl(latitude: number, longitude: number) {
  const lngSpan = 0.008 / Math.max(0.25, Math.cos(latitude * Math.PI / 180));
  const bbox = [Math.max(-180, longitude - lngSpan), Math.max(-85, latitude - 0.005),
    Math.min(180, longitude + lngSpan), Math.min(85, latitude + 0.005)].join(",");
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${latitude},${longitude}`;
}

function TaxiRow({ title, basis, taxi, loading }: {
  title: string; basis: string; taxi: LayoverDetail["to_hotel"]; loading: boolean;
}) {
  return (
    <View style={styles.line}>
      <View style={styles.grow}>
        <Text style={styles.strong}>{title}</Text>
        <Text style={styles.muted}>{basis}</Text>
        {!taxi && !loading && <Text style={styles.muted}>Estimate unavailable</Text>}
      </View>
      <Text style={styles.strong}>{taxi ? `~${taxi.minutes} min` : "—"}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  reference: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 52, borderWidth: 1,
    borderColor: palette.border, backgroundColor: palette.background, borderRadius: 8, padding: 12,
    marginHorizontal: 12, marginBottom: 10 },
  grow: { flex: 1, minWidth: 0 },
  hidden: { display: "none" },
  daggeld: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 48, padding: 10,
    backgroundColor: palette.card, borderRadius: 8, borderColor: palette.border, borderWidth: 1 },
  hotelCallTitle: { alignSelf: "flex-start", maxWidth: "100%", minHeight: 44, justifyContent: "center" },
  eyebrow: { color: palette.tint, fontWeight: "700", fontSize: 13 },
  content: { padding: 16, paddingBottom: 36, gap: 12 },
  keyTimes: { flexDirection: "row", backgroundColor: palette.card, borderRadius: 8, borderWidth: 1,
    borderColor: palette.border, paddingVertical: 9, paddingHorizontal: 10, gap: 10 },
  divided: { borderLeftWidth: 1, borderLeftColor: palette.border, paddingLeft: 10 },
  keyTime: { color: palette.text, fontSize: 18, fontWeight: "800", fontVariant: ["tabular-nums"] },
  pickupTime: { color: palette.tint, fontSize: 18, fontWeight: "800", fontVariant: ["tabular-nums"] },
  line: { flexDirection: "row", alignItems: "center", gap: 7 },
  section: { borderTopWidth: 1, borderTopColor: palette.border, paddingTop: 9, gap: 6 },
  heading: { color: palette.text, fontSize: 16, fontWeight: "800" },
  estimateBadge: { color: palette.secondary, backgroundColor: palette.card, borderColor: palette.border,
    borderWidth: 1, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 2, fontSize: 11, fontWeight: "700" },
  strong: { color: palette.text, fontSize: 14, fontWeight: "700" },
  muted: { color: palette.secondary, fontSize: 12, fontWeight: "600" },
  button: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 4 },
  link: { color: palette.tint, fontWeight: "700", fontSize: 13 },
  map: { width: "100%", aspectRatio: 400 / 154, borderRadius: 6, overflow: "hidden" },
  mapImage: { width: "100%", height: "100%" },
  credit: { position: "absolute", bottom: 0, right: 0, paddingHorizontal: 4, paddingVertical: 2,
    color: palette.secondary, backgroundColor: palette.background, fontSize: 11 },
});
