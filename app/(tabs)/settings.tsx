import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { DutyImport } from "@/components/DutyImport";
import { LayoverSettings } from "@/components/LayoverSettings";
import {cloudBuild} from "@/services/hostedSession";
import {SignOutButton} from "@/components/HostedGate";
import Colors from "@/constants/Colors";
import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Save,
  Server,
  SlidersHorizontal,
  Trash2,
  Wifi,
  WifiOff,
} from "lucide-react-native";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  BackendApiError,
  FlightLifePreferences,
  BackendHealthResult,
  BackendHealthStatus,
  fetchSystemReadiness,
  fetchBackendHealth,
  fetchPreferences,
  getBackendBaseUrl,
  getConfiguredBackendBaseUrl,
  isRenderBuild,
  normalizeBackendBaseUrl,
  saveBackendBaseUrl,
  SystemReadinessResponse,
  updatePreferences,
} from "@/services/backendApi";
import { clearOperationSnapshots } from "@/services/operationsSnapshotCache";
import { clearFlightChanges } from "@/services/flightChangeMonitor";
import {
  buildSystemReadinessModel,
  ProviderReadinessModel,
} from "@/services/readinessPresentation";
import { clearScheduleCache } from "@/services/scheduleCache";
import { useTimeDisplay } from "@/services/TimeDisplayProvider";
import { displayTime, timeModeLabel } from "@/services/timeDisplay";

type StatusDetails = {
  label: string;
  color: string;
  backgroundColor: string;
  icon: typeof Wifi;
};

type PreferenceDraft = {
  home_base_airport: string;
  ams_walking_buffer_minutes: string;
  home_commute_minutes: string;
  minimum_useful_home_minutes: string;
  material_change_threshold_minutes: string;
};

const IMPORT_TIMESTAMP_MODE_STORAGE_KEY = "flightLife.importTimestampMode";

const statusDetailsByStatus: Record<BackendHealthStatus, StatusDetails> = {
  idle: {
    label: "Not checked",
    color: Colors.light.secondary,
    backgroundColor: Colors.light.border,
    icon: Server,
  },
  checking: {
    label: "Checking",
    color: Colors.light.tint,
    backgroundColor: `${Colors.light.tint}1A`,
    icon: RefreshCw,
  },
  online: {
    label: "Online",
    color: Colors.light.success,
    backgroundColor: `${Colors.light.success}20`,
    icon: Wifi,
  },
  offline: {
    label: "Offline",
    color: Colors.light.danger,
    backgroundColor: `${Colors.light.danger}20`,
    icon: WifiOff,
  },
};

export default function SettingsScreen() {
  const { mode, setMode, reset: resetTimeDisplay } = useTimeDisplay();
  const [apiUrl, setApiUrl] = useState(getBackendBaseUrl());
  const [status, setStatus] = useState<BackendHealthStatus>("idle");
  const [healthResult, setHealthResult] = useState<BackendHealthResult | null>(null);
  const [preferences, setPreferences] = useState<FlightLifePreferences | null>(null);
  const [preferenceDraft, setPreferenceDraft] = useState<PreferenceDraft>(emptyPreferenceDraft);
  const [preferencesLoading, setPreferencesLoading] = useState(false);
  const [preferencesSaving, setPreferencesSaving] = useState(false);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);
  const [preferencesSaved, setPreferencesSaved] = useState(false);
  const [localDataClearConfirming, setLocalDataClearConfirming] = useState(false);
  const [localDataClearing, setLocalDataClearing] = useState(false);
  const [localDataClearStatus, setLocalDataClearStatus] = useState<"cleared" | "error" | null>(null);
  const [systemReadiness, setSystemReadiness] = useState<SystemReadinessResponse | null>(null);
  const [systemReadinessLoading, setSystemReadinessLoading] = useState(false);
  const [systemReadinessError, setSystemReadinessError] = useState<string | null>(null);

  const statusDetails = statusDetailsByStatus[status];
  const StatusIcon = statusDetails.icon;

  const loadPreferencesForUrl = useCallback(async (baseUrl: string) => {
    const normalizedUrl = normalizeBackendBaseUrl(baseUrl);
    if (!normalizedUrl) {
      return;
    }

    setPreferencesLoading(true);
    setPreferencesError(null);
    try {
      const loadedPreferences = await fetchPreferences(normalizedUrl);
      setPreferences(loadedPreferences);
      setPreferenceDraft(toPreferenceDraft(loadedPreferences));
    } catch {
      setPreferencesError("Preferences unavailable");
    } finally {
      setPreferencesLoading(false);
    }
  }, []);

  const loadSystemReadinessForUrl = useCallback(async (baseUrl: string) => {
    const normalizedUrl = normalizeBackendBaseUrl(baseUrl);
    if (!normalizedUrl) {
      return;
    }

    setSystemReadinessLoading(true);
    setSystemReadinessError(null);
    try {
      setSystemReadiness(await fetchSystemReadiness(normalizedUrl));
    } catch (error) {
      setSystemReadinessError(error instanceof Error ? error.message : "Readiness unavailable");
    } finally {
      setSystemReadinessLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    getConfiguredBackendBaseUrl().then((configuredUrl) => {
      if (!mounted) {
        return;
      }
      setApiUrl(configuredUrl);
      void loadPreferencesForUrl(configuredUrl);
      void loadSystemReadinessForUrl(configuredUrl);
    });
    return () => {
      mounted = false;
    };
  }, [loadPreferencesForUrl, loadSystemReadinessForUrl]);

  useFocusEffect(
    useCallback(() => {
      void getConfiguredBackendBaseUrl().then(loadSystemReadinessForUrl);
    }, [loadSystemReadinessForUrl])
  );

  const checkedAtText = displayTime(healthResult?.checkedAt, mode, { device: true });

  const checkConnection = useCallback(async () => {
    const normalizedUrl = normalizeBackendBaseUrl(apiUrl);
    if (!normalizedUrl) {
      setStatus("offline");
      setHealthResult({
        ok: false,
        baseUrl: "",
        checkedAt: new Date().toISOString(),
        message: "API URL required",
      });
      return;
    }

    setStatus("checking");
    try {
      await saveBackendBaseUrl(normalizedUrl);
    } catch (error) {
      setStatus("offline");
      setHealthResult({
        ok: false, baseUrl: normalizedUrl, checkedAt: new Date().toISOString(),
        message: error instanceof BackendApiError ? error.message : "Could not save API URL",
      });
      return;
    }
    const result = await fetchBackendHealth(normalizedUrl);
    setApiUrl(result.baseUrl);
    setHealthResult(result);
    setStatus(result.ok ? "online" : "offline");
    if (result.ok) {
      void loadPreferencesForUrl(result.baseUrl);
      void loadSystemReadinessForUrl(result.baseUrl);
    } else {
      setSystemReadiness(null);
    }
  }, [apiUrl, loadPreferencesForUrl, loadSystemReadinessForUrl]);

  const handleApiUrlChange = (value: string) => {
    setApiUrl(value);
    if (status !== "checking") {
      setStatus("idle");
    }
  };

  const updatePreferenceDraft = (key: keyof PreferenceDraft, value: string) => {
    setPreferenceDraft((currentDraft) => ({ ...currentDraft, [key]: value }));
    setPreferencesSaved(false);
  };

  const savePreferences = useCallback(async () => {
    const parsedDraft = parsePreferenceDraft(preferenceDraft);
    if (!parsedDraft) {
      setPreferencesError("Check preference values");
      return;
    }

    setPreferencesSaving(true);
    setPreferencesError(null);
    setPreferencesSaved(false);
    try {
      const normalizedUrl = await saveBackendBaseUrl(apiUrl);
      const savedPreferences = await updatePreferences(parsedDraft, normalizedUrl);
      setApiUrl(normalizedUrl);
      setPreferences(savedPreferences);
      setPreferenceDraft(toPreferenceDraft(savedPreferences));
      setPreferencesSaved(true);
    } catch (error) {
      if (error instanceof BackendApiError && error.errors.length > 0) {
        setPreferencesError(error.errors.join(", "));
      } else {
        setPreferencesError("Preferences update failed");
      }
    } finally {
      setPreferencesSaving(false);
    }
  }, [apiUrl, preferenceDraft]);

  const clearLocalDeviceData = useCallback(async () => {
    setLocalDataClearing(true);
    setLocalDataClearStatus(null);
    try {
      await Promise.all([
        clearScheduleCache(),
        clearOperationSnapshots(),
        clearFlightChanges(),
        AsyncStorage.removeItem(IMPORT_TIMESTAMP_MODE_STORAGE_KEY),
        resetTimeDisplay(),
      ]);
      setLocalDataClearConfirming(false);
      setLocalDataClearStatus("cleared");
    } catch {
      setLocalDataClearStatus("error");
    } finally {
      setLocalDataClearing(false);
    }
  }, [resetTimeDisplay]);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>Settings</Text>
        </View>
        <View style={styles.panel}>
          <Text accessibilityRole="header" style={styles.panelTitle}>Time display</Text>
          <View style={styles.timeModeGroup}>
            {(["utc", "local"] as const).map(value => (
              <TouchableOpacity key={value} accessibilityRole="radio" accessibilityState={{ checked: mode === value }}
                onPress={() => setMode(value)} style={[styles.timeModeOption, mode === value && styles.timeModeSelected]}>
                <Text style={[styles.label, mode === value && styles.timeModeSelectedText]}>{timeModeLabel(value)}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
        <DutyImport baseUrl={apiUrl} />

        <View style={styles.panel}>
          <View style={styles.panelHeader}>
            <View style={styles.panelTitleGroup}>
              <SlidersHorizontal color={Colors.light.tint} size={22} />
              <Text style={styles.panelTitle}>Preferences</Text>
            </View>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={preferencesLoading}
              onPress={() => loadPreferencesForUrl(apiUrl)}
              style={styles.iconButton}
            >
              <RefreshCw color={Colors.light.tint} size={18} />
            </TouchableOpacity>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>Home Base</Text>
            <TextInput
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={3}
              onChangeText={(value) => updatePreferenceDraft("home_base_airport", value)}
              placeholder="AMS"
              placeholderTextColor={Colors.light.secondary}
              style={styles.input}
              value={preferenceDraft.home_base_airport}
            />
          </View>

          <View style={styles.twoColumnFields}>
            <PreferenceNumberInput
              label="AMS leave buffer"
              onChangeText={(value) => updatePreferenceDraft("ams_walking_buffer_minutes", value)}
              value={preferenceDraft.ams_walking_buffer_minutes}
            />
            <PreferenceNumberInput
              label="Home Commute"
              onChangeText={(value) => updatePreferenceDraft("home_commute_minutes", value)}
              value={preferenceDraft.home_commute_minutes}
            />
            <PreferenceNumberInput
              label="Useful Home"
              onChangeText={(value) => updatePreferenceDraft("minimum_useful_home_minutes", value)}
              value={preferenceDraft.minimum_useful_home_minutes}
            />
            <PreferenceNumberInput
              label="Change Limit"
              onChangeText={(value) => updatePreferenceDraft("material_change_threshold_minutes", value)}
              value={preferenceDraft.material_change_threshold_minutes}
            />
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            disabled={preferencesSaving}
            onPress={savePreferences}
            style={[styles.importButton, preferencesSaving && styles.buttonDisabled]}
          >
            <Save color="#fff" size={18} />
            <Text style={styles.primaryButtonText}>
              {preferencesSaving ? "Saving" : "Save Preferences"}
            </Text>
          </TouchableOpacity>

          {(preferencesError || preferencesSaved || preferences || preferencesLoading) && (
            <View style={styles.preferenceStatusRow}>
              {preferencesError ? (
                <AlertCircle color={Colors.light.danger} size={18} />
              ) : (
                <CheckCircle2 color={Colors.light.success} size={18} />
              )}
              <Text
                style={[
                  styles.preferenceStatusText,
                  preferencesError && { color: Colors.light.danger },
                ]}
              >
                {preferencesError ??
                  (preferencesLoading
                    ? "Loading preferences"
                    : preferencesSaved
                      ? "Preferences saved"
                      : preferences?.updated_at
                        ? "Preferences loaded"
                        : "Defaults loaded")}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.panel}>
          <View style={styles.panelHeader}>
            <View style={styles.panelTitleGroup}>
              <Server color={Colors.light.tint} size={22} />
              <Text style={styles.panelTitle}>Backend</Text>
            </View>
            <View
              style={[
                styles.statusPill,
                { backgroundColor: statusDetails.backgroundColor },
              ]}
            >
              <StatusIcon color={statusDetails.color} size={16} />
              <Text style={[styles.statusText, { color: statusDetails.color }]}>
                {statusDetails.label}
              </Text>
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={styles.label}>API URL</Text>
            <TextInput
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              editable={!cloudBuild()}
              onChangeText={handleApiUrlChange}
              placeholder={isRenderBuild() ? "https://pi.example.ts.net/api" : "http://127.0.0.1:8010"}
              placeholderTextColor={Colors.light.secondary}
              returnKeyType="done"
              style={styles.input}
              value={apiUrl}
            />
            {cloudBuild() && <SignOutButton/>}
          </View>

          <TouchableOpacity
            accessibilityRole="button"
            disabled={status === "checking"}
            onPress={checkConnection}
            style={[
              styles.checkButton,
              status === "checking" && styles.buttonDisabled,
            ]}
          >
            <RefreshCw color="#fff" size={18} />
            <Text style={styles.primaryButtonText}>
              {status === "checking" ? "Checking" : "Check"}
            </Text>
          </TouchableOpacity>

          {healthResult && (
            <View style={styles.resultRow}>
              {healthResult.ok ? (
                <CheckCircle2 color={Colors.light.success} size={18} />
              ) : (
                <AlertCircle color={Colors.light.danger} size={18} />
              )}
              <View style={styles.resultTextGroup}>
                <Text style={styles.resultMessage}>
                  {healthResult.message ?? "No response"}
                </Text>
                {checkedAtText && (
                  <Text style={styles.resultMeta}>Checked {checkedAtText}</Text>
                )}
              </View>
            </View>
          )}

          <SystemReadinessSection
            error={systemReadinessError}
            loading={systemReadinessLoading}
            onRefresh={() => loadSystemReadinessForUrl(apiUrl)}
            readiness={systemReadiness}
          />
        </View>

        <LayoverSettings />

        <View style={styles.panel}>
          <View style={styles.panelHeader}>
            <View style={styles.panelTitleGroup}>
              <Trash2 color={Colors.light.danger} size={22} />
              <Text style={styles.panelTitle}>Clear Local Data</Text>
            </View>
          </View>

          <Text style={styles.resultMeta}>
            Clears the cached schedule and last-known operations on this device.
          </Text>

          {localDataClearStatus && (
            <View
              style={[
                styles.notice,
                localDataClearStatus === "cleared" ? styles.successNotice : styles.errorNotice,
              ]}
            >
              {localDataClearStatus === "cleared" ? (
                <CheckCircle2 color={Colors.light.success} size={18} />
              ) : (
                <AlertCircle color={Colors.light.danger} size={18} />
              )}
              <Text style={styles.resultMessage}>
                {localDataClearStatus === "cleared"
                  ? "Local cached data cleared"
                  : "Could not clear local cached data"}
              </Text>
            </View>
          )}

          {localDataClearConfirming ? (
            <View style={[styles.notice, styles.deleteConfirmNotice]}>
              <AlertCircle color={Colors.light.danger} size={18} />
              <View style={styles.resultTextGroup}>
                <Text style={styles.resultMessage}>Clear local cached data?</Text>
                <Text style={styles.warningText}>
                  Home may show an empty or offline state until it can fetch fresh data from the backend.
                </Text>
                <View style={styles.deleteConfirmActions}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={localDataClearing}
                    onPress={() => setLocalDataClearConfirming(false)}
                    style={styles.confirmCancelButton}
                  >
                    <Text style={styles.confirmCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    disabled={localDataClearing}
                    onPress={clearLocalDeviceData}
                    style={[
                      styles.confirmDeleteButton,
                      localDataClearing && styles.buttonDisabled,
                    ]}
                  >
                    <Text style={styles.confirmDeleteButtonText}>
                      {localDataClearing ? "Clearing" : "Clear"}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          ) : (
            <TouchableOpacity
              accessibilityRole="button"
              disabled={localDataClearing}
              onPress={() => {
                setLocalDataClearStatus(null);
                setLocalDataClearConfirming(true);
              }}
              style={[
                styles.deleteButton,
                styles.localDataClearButton,
                localDataClearing && styles.buttonDisabled,
              ]}
            >
              <Trash2 color={Colors.light.danger} size={16} />
              <Text style={styles.deleteButtonText}>Clear Local Data</Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function PreferenceNumberInput({
  label,
  onChangeText,
  value,
}: {
  label: string;
  onChangeText: (value: string) => void;
  value: string;
}) {
  return (
    <View style={styles.numberField}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        keyboardType="number-pad"
        onChangeText={onChangeText}
        placeholder="0"
        placeholderTextColor={Colors.light.secondary}
        style={styles.input}
        value={value}
      />
    </View>
  );
}

function SystemReadinessSection({
  error,
  loading,
  onRefresh,
  readiness,
}: {
  error: string | null;
  loading: boolean;
  onRefresh: () => void;
  readiness: SystemReadinessResponse | null;
}) {
  const { mode } = useTimeDisplay();
  const model = buildSystemReadinessModel(readiness, mode);
  const HeaderIcon = model ? (model.needsAttention ? AlertCircle : CheckCircle2) : RefreshCw;
  const headerIconColor = model
    ? model.needsAttention
      ? Colors.light.warning
      : Colors.light.success
    : Colors.light.secondary;

  return (
    <View style={styles.readinessSection}>
      <View style={styles.readinessHeader}>
        <View style={styles.panelTitleGroup}>
          <HeaderIcon color={headerIconColor} size={18} />
          <Text style={styles.sectionTitle}>Operational readiness</Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          disabled={loading}
          onPress={onRefresh}
          style={styles.iconButton}
        >
          {loading ? (
            <ActivityIndicator color={Colors.light.tint} size="small" />
          ) : (
            <RefreshCw color={Colors.light.tint} size={18} />
          )}
        </TouchableOpacity>
      </View>

      {error ? (
        <Text style={styles.warningText}>{error}</Text>
      ) : model ? (
        <>
          <Text style={styles.resultMeta}>
            {model.titleLabel}
            {model.generatedAtLabel ? ` · Checked ${model.generatedAtLabel}` : ""}
          </Text>
          <View style={styles.readinessList}>
            {model.providers.map((provider) => (
              <ProviderReadinessRow key={provider.id} provider={provider} />
            ))}
          </View>
        </>
      ) : (
        <Text style={styles.resultMeta}>
          {loading ? "Checking provider readiness" : "Provider readiness not checked yet"}
        </Text>
      )}
    </View>
  );
}

function ProviderReadinessRow({ provider }: { provider: ProviderReadinessModel }) {
  const isReady = provider.tone === "success";

  return (
    <View style={styles.providerRow}>
      {isReady ? (
        <CheckCircle2 color={Colors.light.success} size={16} />
      ) : (
        <AlertCircle color={Colors.light.warning} size={16} />
      )}
      <View style={styles.resultTextGroup}>
        <View style={styles.providerTitleRow}>
          <Text style={styles.providerLabel}>{provider.label}</Text>
          <Text
            style={[
              styles.providerStatus,
              { color: isReady ? Colors.light.success : Colors.light.warning },
            ]}
          >
            {provider.statusLabel}
          </Text>
        </View>
        <Text style={styles.resultMeta}>{provider.detailLabel}</Text>
      </View>
    </View>
  );
}

const emptyPreferenceDraft: PreferenceDraft = {
  home_base_airport: "",
  ams_walking_buffer_minutes: "",
  home_commute_minutes: "",
  minimum_useful_home_minutes: "",
  material_change_threshold_minutes: "",
};

const toPreferenceDraft = (preferences: FlightLifePreferences): PreferenceDraft => ({
  home_base_airport: preferences.home_base_airport,
  ams_walking_buffer_minutes: String(preferences.ams_walking_buffer_minutes),
  home_commute_minutes: String(preferences.home_commute_minutes),
  minimum_useful_home_minutes: String(preferences.minimum_useful_home_minutes),
  material_change_threshold_minutes: String(preferences.material_change_threshold_minutes),
});

const parsePreferenceDraft = (draft: PreferenceDraft) => {
  const numericFields = {
    ams_walking_buffer_minutes: Number(draft.ams_walking_buffer_minutes),
    home_commute_minutes: Number(draft.home_commute_minutes),
    minimum_useful_home_minutes: Number(draft.minimum_useful_home_minutes),
    material_change_threshold_minutes: Number(draft.material_change_threshold_minutes),
  };

  if (
    draft.home_base_airport.trim().length !== 3 ||
    Object.values(numericFields).some((value) => !Number.isInteger(value) || value < 0)
  ) {
    return null;
  }

  return {
    home_base_airport: draft.home_base_airport.trim().toUpperCase(),
    ...numericFields,
  };
};

const styles = StyleSheet.create({
  timeModeGroup: { flexDirection: "row", borderColor: Colors.light.border, borderWidth: 1, borderRadius: 8, overflow: "hidden" },
  timeModeOption: { flex: 1, minHeight: 44, alignItems: "center", justifyContent: "center" },
  timeModeSelected: { backgroundColor: Colors.light.tint },
  timeModeSelectedText: { color: "#fff" },
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  content: {
    paddingBottom: 32,
  },
  header: {
    padding: 20,
    paddingBottom: 10,
  },
  title: {
    color: Colors.light.text,
    fontSize: 32,
    fontWeight: "700",
    marginBottom: 4,
  },
  panel: {
    backgroundColor: Colors.light.card,
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    marginHorizontal: 20,
    marginTop: 8,
    padding: 16,
  },
  panelHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 18,
  },
  panelTitleGroup: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
  },
  panelTitle: {
    color: Colors.light.text,
    fontSize: 18,
    fontWeight: "700",
  },
  statusPill: {
    alignItems: "center",
    borderRadius: 999,
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  statusText: {
    fontSize: 13,
    fontWeight: "700",
  },
  fieldGroup: {
    marginBottom: 14,
  },
  label: {
    color: Colors.light.secondary,
    fontSize: 13,
    fontWeight: "700",
    marginBottom: 8,
    textTransform: "uppercase",
  },
  input: {
    backgroundColor: "#fff",
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    color: Colors.light.text,
    fontSize: 16,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  iconButton: {
    alignItems: "center",
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    height: 38,
    justifyContent: "center",
    width: 38,
  },
  twoColumnFields: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 14,
  },
  numberField: {
    flexBasis: "47%",
    flexGrow: 1,
    minWidth: 132,
  },
  checkButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    backgroundColor: Colors.light.tint,
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 16,
  },
  importButton: {
    alignItems: "center",
    alignSelf: "stretch",
    backgroundColor: Colors.light.tint,
    borderRadius: 8,
    flexDirection: "row",
    gap: 8,
    justifyContent: "center",
    minHeight: 48,
    paddingHorizontal: 16,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  primaryButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
  resultRow: {
    alignItems: "flex-start",
    borderTopColor: Colors.light.border,
    borderTopWidth: 1,
    flexDirection: "row",
    gap: 10,
    marginTop: 16,
    paddingTop: 14,
  },
  resultTextGroup: {
    flex: 1,
  },
  resultMessage: {
    color: Colors.light.text,
    fontSize: 15,
    fontWeight: "600",
  },
  resultMeta: {
    color: Colors.light.secondary,
    fontSize: 13,
    marginTop: 2,
  },
  readinessSection: {
    borderTopColor: Colors.light.border,
    borderTopWidth: 1,
    gap: 10,
    marginTop: 16,
    paddingTop: 14,
  },
  readinessHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  readinessList: {
    gap: 8,
    marginTop: 2,
  },
  providerRow: {
    alignItems: "flex-start",
    backgroundColor: "#fff",
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 10,
  },
  providerTitleRow: {
    alignItems: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    justifyContent: "space-between",
  },
  providerLabel: {
    color: Colors.light.text,
    flex: 1,
    fontSize: 14,
    fontWeight: "800",
    minWidth: 150,
  },
  providerStatus: {
    fontSize: 12,
    fontWeight: "800",
    textTransform: "uppercase",
  },
  notice: {
    alignItems: "flex-start",
    borderRadius: 8,
    flexDirection: "row",
    gap: 10,
    marginTop: 14,
    padding: 12,
  },
  errorNotice: {
    backgroundColor: `${Colors.light.danger}12`,
    borderColor: `${Colors.light.danger}40`,
    borderWidth: 1,
  },
  successNotice: {
    backgroundColor: `${Colors.light.success}12`,
    borderColor: `${Colors.light.success}40`,
    borderWidth: 1,
  },
  deleteConfirmNotice: {
    backgroundColor: `${Colors.light.danger}10`,
    borderColor: `${Colors.light.danger}35`,
    borderWidth: 1,
    marginBottom: 14,
  },
  deleteConfirmActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 10,
  },
  confirmCancelButton: {
    alignItems: "center",
    borderColor: Colors.light.border,
    borderRadius: 8,
    borderWidth: 1,
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  confirmCancelText: {
    color: Colors.light.secondary,
    fontSize: 14,
    fontWeight: "700",
  },
  confirmDeleteButton: {
    alignItems: "center",
    backgroundColor: Colors.light.danger,
    borderRadius: 8,
    minHeight: 40,
    paddingHorizontal: 14,
    justifyContent: "center",
  },
  confirmDeleteButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "800",
  },
  deleteButton: {
    alignItems: "center",
    alignSelf: "flex-start",
    borderColor: `${Colors.light.danger}50`,
    borderRadius: 8,
    borderWidth: 1,
    flexDirection: "row",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
  },
  deleteButtonText: {
    color: Colors.light.danger,
    fontSize: 14,
    fontWeight: "700",
  },
  localDataClearButton: {
    marginTop: 14,
  },
  warningText: {
    color: Colors.light.secondary,
    fontSize: 13,
    marginTop: 3,
  },
  sectionTitle: {
    color: Colors.light.text,
    fontSize: 16,
    fontWeight: "800",
  },
  preferenceStatusRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    marginTop: 12,
  },
  preferenceStatusText: {
    color: Colors.light.secondary,
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
  },
});
