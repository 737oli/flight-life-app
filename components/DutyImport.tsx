import Colors from "@/constants/Colors";
import {
  fetchNextSevenDaysSchedule,
  normalizeBackendBaseUrl,
  previewSharedRoster,
  type RosterSource,
  type SharedRosterPreview,
  type SharedRosterRefresh,
} from "@/services/backendApi";
import { formatImportTimestamp, formatWarning } from "@/services/importHistoryPresentation";
import { refreshRoster, useRosterSyncStatus } from "@/services/sharedRosterSync";
import { FileDown } from "lucide-react-native";
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";

export function DutyImport({ baseUrl }: { baseUrl: string }) {
  const [visible, setVisible] = useState(false);
  const [source, setSource] = useState<RosterSource>();
  const [preview, setPreview] = useState<SharedRosterPreview>();
  const [result, setResult] = useState<SharedRosterRefresh>();
  const [loading, setLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string>();
  const [linkError, setLinkError] = useState(false);
  const [importAttempted, setImportAttempted] = useState(false);
  const request = useRef(0);
  const sync = useRosterSyncStatus(baseUrl);
  const canOpen = Boolean(normalizeBackendBaseUrl(baseUrl));
  const close = () => {
    request.current += 1;
    setVisible(false);
  };

  const loadPreview = async () => {
    const attempt = ++request.current;
    setLoading(true);
    setResult(undefined);
    setPreview(undefined);
    setPreviewError(undefined);
    setSource(undefined);
    setLinkError(false);
    setImportAttempted(false);
    try {
      const schedule = await fetchNextSevenDaysSchedule({ baseUrl });
      if (attempt !== request.current) return;
      setSource(schedule.roster_source);
      if (!schedule.roster_source?.preview_available) {
        setPreviewError("Connect Flight desk in the backend to import duties.");
        return;
      }
      const comparison = await previewSharedRoster(baseUrl);
      if (attempt === request.current) setPreview(comparison);
    } catch (error) {
      if (attempt === request.current) {
        setPreviewError(error instanceof Error ? error.message : "Duty Plan preview unavailable.");
      }
    } finally {
      if (attempt === request.current) setLoading(false);
    }
  };

  const lastRefresh = result?.last_successful_refresh ?? source?.last_successful_refresh;

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        disabled={!canOpen}
        onPress={() => {
          setVisible(true);
          void loadPreview();
        }}
        style={[styles.primary, styles.trigger, !canOpen && styles.disabled]}
      >
        <FileDown color="#fff" size={18} />
        <Text style={styles.primaryText}>Import Duty</Text>
      </TouchableOpacity>
      <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
        <View style={styles.backdrop}>
          <View accessibilityViewIsModal style={styles.dialog}>
            <Text accessibilityRole="header" style={styles.title}>Import Duty</Text>
            <ScrollView contentContainerStyle={styles.body}>
              {lastRefresh && (
                <Text style={styles.resultMeta}>Last imported {formatImportTimestamp(lastRefresh, "local")}</Text>
              )}
              {loading && (
                <View style={styles.row} accessibilityLiveRegion="polite">
                  <ActivityIndicator color={Colors.light.tint} />
                  <Text style={styles.resultMeta}>Loading Flight desk preview…</Text>
                </View>
              )}
              {previewError && (
                <Text accessibilityLiveRegion="polite" style={styles.warningText}>{previewError}</Text>
              )}
              {source?.preview_available && source.mode === "local_pdf" && (
                <Text style={styles.resultMeta}>Preview only. Enable the shared roster on the backend to import duties.</Text>
              )}
              {preview && !result && <RosterComparison preview={preview} />}
              {importAttempted && sync.error && !result && (
                <Text accessibilityLiveRegion="polite" style={styles.warningText}>{sync.error}</Text>
              )}
              {result && (
                <Text accessibilityLiveRegion="polite" style={styles.resultMessage}>
                  {result.status === "coverage_unavailable"
                    ? "Flight desk has no published duties in this period. Your saved schedule is still available."
                    : result.changed_dates === 0
                      ? "Your schedule is up to date."
                      : `Updated ${result.changed_dates} roster ${result.changed_dates === 1 ? "date" : "dates"}.`}
                </Text>
              )}
              {source?.flight_desk_url && (
                <TouchableOpacity
                  accessibilityRole="link"
                  onPress={() => void Linking.openURL(source.flight_desk_url).catch(() => setLinkError(true))}
                  style={styles.inlineRetryButton}
                >
                  <Text style={styles.inlineRetryText}>Open Flight desk</Text>
                </TouchableOpacity>
              )}
              {linkError && <Text style={styles.warningText}>Could not open Flight desk.</Text>}
            </ScrollView>
            <View style={styles.footer}>
              <TouchableOpacity accessibilityRole="button" onPress={close} style={styles.secondary}>
                <Text style={styles.inlineRetryText}>{result ? "Done" : "Close"}</Text>
              </TouchableOpacity>
              {!loading && previewError && (!source || source.preview_available) && (
                <TouchableOpacity accessibilityRole="button" onPress={() => void loadPreview()} style={styles.primary}>
                  <Text style={styles.primaryText}>Retry preview</Text>
                </TouchableOpacity>
              )}
              {preview && source?.mode === "shared" && !result && (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={sync.pending}
                  onPress={async () => {
                    const attempt = request.current;
                    setImportAttempted(true);
                    const imported = await refreshRoster({ baseUrl, manual: true });
                    if (imported && attempt === request.current) setResult(imported);
                  }}
                  style={[styles.primary, sync.pending && styles.disabled]}
                >
                  <Text style={styles.primaryText}>{sync.pending ? "Importing…" : "Import schedule"}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

function RosterComparison({ preview }: { preview: SharedRosterPreview }) {
  const [showMissing, setShowMissing] = useState(false);
  const missing = preview.dates.filter((day) => day.change === "missing");
  const dates = preview.dates.filter((day) =>
    day.conflict || day.change === "changed" || day.change === "added" ||
    (day.change === "missing" && (day.had_saved_data || showMissing))
  );

  return (
    <View style={styles.resultTextGroup}>
      <Text style={styles.resultMessage}>{preview.period.start} to {preview.period.end}</Text>
      <Text style={styles.resultMeta}>
        {preview.dates.filter((day) => day.change === "added").length} added ·{" "}
        {preview.dates.filter((day) => day.change === "changed").length} changed ·{" "}
        {missing.length} missing · {preview.dates.filter((day) => day.conflict).length} conflicts
      </Text>
      {missing.some((day) => !day.had_saved_data && !day.conflict) && (
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => setShowMissing(!showMissing)}
          style={styles.inlineRetryButton}
        >
          <Text style={styles.inlineRetryText}>
            {showMissing ? "Hide uncovered dates" : "Show all uncovered dates"}
          </Text>
        </TouchableOpacity>
      )}
      {dates.map((day) => (
        <View key={day.date}>
          <Text style={styles.resultMeta}>
            {day.date} · {day.change}{day.conflict ? " · publication conflict" : ""}
          </Text>
          {day.fields.map((field) => {
            const values = day.differences?.[field];
            const describe = (value: NonNullable<typeof values>["saved"]) =>
              Array.isArray(value) ? value.filter(Boolean).join(" · ") || "—" : value ?? "—";
            return (
              <View key={field}>
                <Text style={styles.quietNote}>{formatWarning(field)}</Text>
                {values?.saved !== undefined && (
                  <Text style={styles.resultMeta}>Saved: {describe(values.saved)}</Text>
                )}
                {values?.published !== undefined && (
                  <Text style={styles.resultMeta}>Flight desk: {describe(values.published)}</Text>
                )}
              </View>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    alignSelf: "flex-start",
    marginHorizontal: 20,
    marginBottom: 8,
  },
  primary: {
    alignItems: "center",
    backgroundColor: Colors.light.tint,
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  primaryText: { color: "#fff", fontSize: 15, fontWeight: "700" },
  disabled: { opacity: 0.6 },
  backdrop: {
    alignItems: "center",
    backgroundColor: "rgba(0, 0, 0, 0.5)",
    flex: 1,
    justifyContent: "center",
    padding: 20,
  },
  dialog: {
    backgroundColor: Colors.light.background,
    borderRadius: 12,
    maxHeight: "85%",
    maxWidth: 560,
    padding: 20,
    width: "100%",
  },
  title: { color: Colors.light.text, fontSize: 22, fontWeight: "700", marginBottom: 12 },
  body: { gap: 10 },
  row: { alignItems: "center", flexDirection: "row", gap: 8 },
  footer: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 16 },
  secondary: { alignItems: "center", justifyContent: "center", minHeight: 44, paddingHorizontal: 12 },
  resultTextGroup: { gap: 6 },
  resultMessage: { color: Colors.light.text, fontSize: 15, fontWeight: "600" },
  resultMeta: { color: Colors.light.secondary, fontSize: 14 },
  warningText: { color: Colors.light.text, fontSize: 14 },
  quietNote: { color: Colors.light.text, fontSize: 14, fontWeight: "600" },
  inlineRetryButton: { alignSelf: "flex-start", justifyContent: "center", minHeight: 32 },
  inlineRetryText: { color: Colors.light.tint, fontSize: 15, fontWeight: "600" },
});
