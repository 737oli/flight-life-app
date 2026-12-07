import { ChevronLeft } from "lucide-react-native";
import React from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Colors from "@/constants/Colors";
import type { LayoverDetail } from "@/services/backendApi";
import { formatDisplayDate } from "@/services/decisionPresentation";
import { useTimeDisplay } from "@/services/TimeDisplayProvider";
import { displayTime } from "@/services/timeDisplay";
import { styles as dashboard } from "./flightDashboardStyles";

const palette = Colors.light;
const number = new Intl.NumberFormat("nl-NL", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const eur = new Intl.NumberFormat("nl-NL", { style: "currency", currency: "EUR" });
const rateNumber = new Intl.NumberFormat("nl-NL", { maximumFractionDigits: 5 });

export function daggeldEuroTotal(rates: LayoverDetail["daggeld"]) {
  const amount = rates?.total_eur ?? (rates?.currency === "EUR" ? rates.total : null);
  return amount == null ? null : eur.format(Number(amount));
}

export function DaggeldDetail({ detail, arrivalDay, onBack }: {
  detail: LayoverDetail; arrivalDay: string; onBack: () => void;
}) {
  const { mode } = useTimeDisplay();
  const rates = detail.daggeld;
  const clock = (at?: string | null) => displayTime(at, mode, { zone: detail.timezone, day: true });
  const start = clock(detail.scheduled_on_blocks_at);
  const end = clock(detail.scheduled_off_blocks_at);
  const quote = rates?.exchange_rate;
  const total = daggeldEuroTotal(rates);
  const amount = (value?: string | null) => value == null ? "—" : `${number.format(Number(value))} ${rates?.currency}`;
  return (
    <>
      <View style={[dashboard.modalHeader, dashboard.flightModalHeader]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to hotel details" onPress={onBack} style={styles.back}>
          <ChevronLeft size={24} color={palette.tint} />
        </Pressable>
        <View style={dashboard.modalTitleGroup}>
          <Text accessibilityRole="header" style={dashboard.modalTitle}>Daggeld · {detail.station}</Text>
          <Text style={dashboard.modalSubtitle}>{formatDisplayDate(arrivalDay)}</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {rates ? <>
          <View style={styles.group}>
            {rates.meals?.map(({ kind, count, amount: subtotal }) => {
              const unit = rates.daily_rates?.[kind];
              return <AmountRow key={kind} label={`${count} × ${kind}${unit != null ? ` at ${amount(unit)}` : ""}`}
                value={amount(subtotal)} />;
            })}
            <AmountRow label={`Sundries · ${rates.sundries_percent}%${rates.daily_rates?.sundries != null
              ? ` of ${amount(rates.daily_rates.sundries)}` : ""}`} value={amount(rates.sundries)} />
            <View style={styles.total}>
              {rates.currency !== "EUR" && <AmountRow label="Total" value={amount(rates.total)} />}
              <AmountRow label="Estimated total in euros" value={total ?? "—"} emphasis />
            </View>
          </View>
          {rates.daily_rates && <View style={styles.daily}>
            <Text style={styles.heading}>Daily rates · {detail.station}</Text>
            <View style={styles.columns}>
              {(["lunch", "dinner", "sundries"] as const).map(kind => <View key={kind} style={styles.column}>
                <Text style={[styles.label, styles.capitalize]}>{kind}</Text>
                <Text style={styles.value}>{amount(rates.daily_rates?.[kind])}</Text>
              </View>)}
            </View>
          </View>}
          <View style={styles.group}>
            {start && end && <Text style={styles.label}>
              Scheduled on-block to off-block: {start} → {end}
              {" · "}{Math.floor(rates.stay_minutes / 60)}h {rates.stay_minutes % 60}m
            </Text>}
            <Text style={styles.label}>{rates.source === "demo" ? "Demo station rates" : `Station rates from ${rates.effective_from}`}</Text>
            {quote ? <Text style={styles.label}>
              1 {rates.currency} ≈ {rateNumber.format(Number(quote.eur_per_unit))} EUR · {quote.source} · {quote.date}
            </Text> : !total && rates.total != null ? <Text style={styles.label}>Euro exchange rate unavailable</Text> : null}
            {rates.total == null && <Text style={styles.label}>Meal rates incomplete</Text>}
          </View>
        </> : <Text style={styles.label}>Daggeld estimate unavailable</Text>}
      </ScrollView>
    </>
  );
}

function AmountRow({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return <View style={styles.row}>
    <Text style={[styles.label, styles.rowLabel, emphasis && styles.heading]}>{label}</Text>
    <Text style={[styles.value, emphasis && styles.euro]}>{value}</Text>
  </View>;
}

const styles = StyleSheet.create({
  back: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  content: { padding: 16, paddingBottom: 36, gap: 16 },
  group: { gap: 8 },
  row: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  rowLabel: { flex: 1, minWidth: 0 },
  total: { gap: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: palette.border },
  daily: { backgroundColor: palette.card, borderRadius: 8, borderWidth: 1, borderColor: palette.border, padding: 12, gap: 8 },
  columns: { flexDirection: "row", gap: 8 },
  column: { flex: 1, minWidth: 0, gap: 2 },
  heading: { color: palette.text, fontSize: 16, fontWeight: "800" },
  label: { color: palette.secondary, fontSize: 13, fontWeight: "600" },
  capitalize: { textTransform: "capitalize" },
  value: { color: palette.text, fontSize: 14, fontWeight: "700", fontVariant: ["tabular-nums"] },
  euro: { fontSize: 18, fontWeight: "800" },
});
