import AsyncStorage from "@react-native-async-storage/async-storage";
import { apiFetch as fetch, cloudBuild } from "./hostedSession";

const DEFAULT_BACKEND_BASE_URL = "http://127.0.0.1:8010";
const DEFAULT_TIMEOUT_MS = 5000;
const BACKEND_BASE_URL_STORAGE_KEY = "flightLife.backendBaseUrl";

export type BackendHealthStatus = "idle" | "checking" | "online" | "offline";

export type BackendHealthResult = {
  ok: boolean;
  baseUrl: string;
  checkedAt: string;
  message?: string;
  status?: number;
};

export type ProviderReadinessStatus = "ready" | "partial" | "not_configured" | string;

export type ProviderReadiness = {
  id: string;
  label: string;
  category: "live_operations" | "decision_context" | string;
  status: ProviderReadinessStatus;
  missing: string[];
  notes: string[];
  model?: string;
};

export type SystemReadinessResponse = {
  status: "ok" | string;
  readiness: "ready" | "attention" | string;
  generated_at: string;
  providers: ProviderReadiness[];
  warnings: string[];
};

export type RosterPeriod = {
  start: string;
  end: string;
};

export type RosterImportSummary = {
  roster_period: RosterPeriod;
  duty_days_parsed: number;
  flight_legs_parsed: number;
  rests_parsed: number;
  taxis_parsed: number;
  hotel_stays_parsed: number;
  parser_warning_count?: number;
  flight_duty_days_without_legs?: number;
  inserted_dates: number;
  updated_dates: number;
  unchanged_dates: number;
  warnings: string[];
  decisions_marked_needs_review: number;
};

export type RosterImportResponse = {
  status: "imported";
  import_id: number;
  source_filename: string;
  summary: RosterImportSummary;
  warnings: string[];
};

export type SourcePdfState = {
  state: "stored_locally" | "deleted" | "not_stored" | string;
  label: string;
  can_delete: boolean;
  deleted_at: string | null;
};

export type RosterImportHistoryItem = {
  id: number;
  source_filename: string;
  created_at: string | null;
  period_start: string | null;
  period_end: string | null;
  duty_days_parsed: number;
  flight_legs_parsed: number;
  inserted_dates: number;
  updated_dates: number;
  unchanged_dates: number;
  parser_warning_count: number;
  warning_preview: string[];
  remaining_warning_count: number;
  flight_duty_days_without_legs: number;
  decisions_marked_needs_review: number;
  source_pdf: SourcePdfState;
};

export type RosterImportHistoryResponse = {
  status: "ok" | "empty" | string;
  current_import: RosterImportHistoryItem | null;
  imports: RosterImportHistoryItem[];
  has_preserved_days_outside_current_period: boolean;
};

export type DeleteRosterImportSourcePdfResponse = {
  status: "ok" | string;
  import: RosterImportHistoryItem;
};

export type RosterImportErrorResponse = {
  status?: "rejected";
  errors?: string[];
  warnings?: string[];
};

export type RosterUploadFile = {
  uri: string;
  name: string;
  mimeType?: string;
  file?: Blob;
};

export type FlightLifePreferences = {
  home_base_airport: string;
  ams_walking_buffer_minutes: number;
  home_commute_minutes: number;
  minimum_useful_home_minutes: number;
  material_change_threshold_minutes: number;
  updated_at: string | null;
};

export type PreferencesResponse = {
  status: "ok";
  preferences: FlightLifePreferences;
};

export type PreferencesUpdate = Partial<Omit<FlightLifePreferences, "updated_at">>;

export type ScheduleFlight = {
  turnaround?: AmsTurnaround | null;
  operations_departure_at?: string;
  flight_leg_id?: number;
  sequence: number;
  flight_number: string;
  dep_airport: string;
  arr_airport: string;
  scheduled_departure_time: string | null;
  scheduled_arrival_time: string | null;
  aircraft_code: string | null;
  departure_at_utc?: string | null;
  arrival_at_utc?: string | null;
  movement_kind?: "operating" | "deadhead" | "unknown" | null;
};

export type ScheduleDuty = {
  type: string;
  start: string | null;
  end: string | null;
  end_next_day: boolean;
  overnight_station: string | null;
  start_at_utc?: string | null;
  end_at_utc?: string | null;
};

export type ScheduleDay = {
  date: string;
  weekday: string;
  kind: "flight_duty" | "off_day" | "other_duty" | "missing_roster" | string;
  duty: ScheduleDuty | null;
  flights: ScheduleFlight[];
  hotel: Record<string, unknown> | null;
  taxis: Record<string, unknown>[];
  coverage?: "local" | "published" | "missing" | "stale" | "conflict";
  station_timezones?: Record<string, string>;
  publication?: { document_id: string; parse_id: string; issued_at_utc: string } | null;
  duties?: {
    sequence: number;
    start_at_utc: string;
    end_at_utc: string | null;
    check_in_airport: string;
    check_out_airport: string | null;
    flight_sequences: number[];
    reported_fdp_minutes: number | null;
  }[];
  activities?: {
    code: string;
    station: string | null;
    description: string | null;
    start_utc: string | null;
    end_utc: string | null;
  }[];
  pickups?: { at_utc: string }[];
  hotel_stays?: { hotel_ref: string; station: string }[];
  layover?: LayoverPreview;
  layover_continuation?: LayoverPreview & { arrival_day: string };
  layover_pickups?: (LayoverPreview & { duty_sequence: number | null; arrival_day: string })[];
  warnings: string[];
};

export type LayoverPreview = {
  station: string;
  hotel_ref: string;
  hotel_name: string | null;
  hotel_phone?: string | null;
  pickup_at: string | null;
  show_pickup?: boolean;
  report_at?: string | null;
  off_duty_at?: string | null;
  timezone: string;
};

type LayoverTaxi = {
  minutes: number; eta_at: string | null; depart_at?: string; fetched_at?: string;
  source?: string; point_confidence?: "crew_point" | "terminal_area";
};
export type LayoverWeather = {
  temperature_c: number | null; weather_code: number | null; wind_gusts_kmh: number | null;
  fetched_at?: string; source?: string;
};
export type LayoverDetail = LayoverPreview & {
  report_at: string | null;
  alcohol_cutoff_at?: string | null;
  scheduled_on_blocks_at?: string | null;
  scheduled_off_blocks_at?: string | null;
  plan_source?: "local_roster" | "duty_plan";
  off_duty_at: string | null;
  hotel_location: { map_id: string | null; address: string; latitude: number; longitude: number } | null;
  location_confidence?: "verified" | "matched" | null;
  hotel_lookup_status?: "matched" | "unclear" | "not_found" | "unavailable";
  to_hotel: LayoverTaxi | null;
  to_airport: LayoverTaxi | null;
  return_warning?: { status: "tight" | "at_or_after_report"; margin_minutes: number; buffer_minutes: number } | null;
  weather: { arrival?: LayoverWeather; pickup?: LayoverWeather };
  daggeld: {
    currency: string; sundries: string; sundries_percent: number; stay_minutes: number;
    effective_from: string; source?: "demo";
    meals?: { kind: "lunch" | "dinner"; count: number; amount: string | null }[];
    total?: string | null;
    total_eur?: string | null;
    daily_rates?: Partial<Record<"lunch" | "dinner" | "sundries", string>>;
    exchange_rate?: { eur_per_unit: string; date: string; source: "ECB" | "Demo" } | null;
  } | null;
};

export type LayoverPoint = { latitude: number; longitude: number };
export type LayoverStation = {
  timezone: string;
  report_buffer_minutes: number;
  terminal_area: LayoverPoint | null;
  arrival_pickup: LayoverPoint | null;
  departure_dropoff: LayoverPoint | null;
  hotels: (LayoverPoint & { name: string; address: string; aliases: string[] })[];
};
export type DaggeldPreview = {
  effective_from: string; station_count: number; warnings: string[];
  fingerprint: string; previous_fingerprint: string | null; action: "add" | "replace" | "unchanged";
};

export type LastImportMetadata = {
  id: number;
  source_filename: string;
  period_start: string | null;
  period_end: string | null;
  created_at: string | null;
  summary: RosterImportSummary;
};

export type RosterSource = {
  mode: "local_pdf" | "shared";
  status: "preview" | "ready" | "awaiting_refresh" | "coverage_unavailable";
  preview_available: boolean;
  flight_desk_url: string;
  covered_period: RosterPeriod | null;
  last_successful_refresh: string | null;
  gaps: string[];
  conflicts: string[];
  stale_dates: string[];
};

export type SharedRosterPreview = {
  period: RosterPeriod;
  dates: {
    date: string;
    change: "added" | "changed" | "unchanged" | "missing";
    conflict: boolean;
    had_saved_data?: boolean;
    fields: string[];
    differences?: Record<string, { saved?: RosterComparisonValue; published?: RosterComparisonValue }>;
  }[];
};

type RosterComparisonValue = string | number | (string | null)[];

export type SharedRosterRefresh = {
  status: "ok" | "coverage_unavailable";
  changed_dates: number;
  last_successful_refresh: string | null;
};

export type ScheduleResponse = {
  status: "ok" | "empty" | string;
  generated_at: string;
  start_date: string;
  end_date: string;
  last_import: LastImportMetadata | null;
  roster_source?: RosterSource;
  days: ScheduleDay[];
};

export type NextSevenDaysSchedule = ScheduleResponse;

export type RosterCycleWeeks = Record<string, number>;

export type OperationsScheduledFlight = {
  departure_timezone?: string | null;
  flight_number: string;
  dep_airport: string;
  arr_airport: string;
  departure_date: string;
  departure_time: string | null;
  arrival_time: string | null;
  departure_at: string | null;
  aircraft_code: string | null;
};

export type OperationsWalkingStart = {
  time: string | null;
  at: string | null;
  buffer_minutes: number;
};

export type OperationsLiveData = {
  crew_transport?: "bus" | "walk" | null;
  tobt?: string | null;
  flight_number: string | null;
  carrier_code: string | null;
  departure_airport: string | null;
  arrival_airport: string | null;
  scheduled_departure: string | null;
  latest_departure: string | null;
  scheduled_arrival: string | null;
  latest_arrival: string | null;
  delay_minutes: number | null;
  parking_position: string | null;
  ctot: string | null;
  tsat: string | null;
  previous_flight_arrival: string | null;
  previous_flight_number?: string | null;
  previous_flight_estimated_on_blocks?: string | null;
  previous_flight_estimated_arrival?: string | null;
  previous_flight_scheduled_arrival?: string | null;
  aircraft_registration: string | null;
  aircraft_type: string | null;
  status: string | null;
};

export type FlightOperationsResponse = {
  turnaround?: AmsTurnaround | null;
  following_turnaround?: AmsTurnaround | null;
  flight_leg_id: number;
  status: "scheduled_only" | "ok" | "live_unavailable" | string;
  eligibility: "outside_window" | "eligible" | "not_eligible" | string;
  operations_window_minutes: number;
  operations_window?: "same_day";
  minutes_until_departure: number | null;
  scheduled: OperationsScheduledFlight;
  walking_start: OperationsWalkingStart | null;
  live: OperationsLiveData | null;
  warnings: string[];
};

export type FlightCdmResponse =
  | { status: "ok"; source: "schiphol_cdm"; retrieved_at: string | null; page_time?: string; tobt: string | null;
      tsat: string | null; ctot: string | null; departure_runway: string | null }
  | { status: "disabled" | "not_eligible" | "unavailable" | "rate_limited" | "not_found" |
      "ambiguous" | "unrecognized_result" | "unverified_context" };

export type AmsTurnaround = {
  basis: string;
  inbound_id: number;
  outbound_id: number;
  on_blocks_at: string | null;
  at_bmc: string | null;
  leave_bmc_at: string | null;
  off_blocks_at?: string | null;
  turnaround_minutes?: number | null;
  on_blocks_source: "actual" | "estimated" | "scheduled";
  departure_source: "tobt" | "scheduled";
  minutes_at_bmc: number | null;
  minimum_minutes: number;
  worth_visit: boolean | null;
  provisional: boolean;
};

export type StayVsHomeChoice = "go_home" | "stay_outstation";
export type StayVsHomeRecommendation = StayVsHomeChoice | "needs_review";
export type StayVsHomeState = "recommended" | "overridden" | "needs_review" | string;

export type StayVsHomeManualOverride = {
  choice: StayVsHomeChoice;
  status: "confirmed" | "needs_review" | string;
};

export type StayVsHomeReasoning = {
  arrival_station?: string | null;
  home_base_airport?: string | null;
  next_duty_date?: string | null;
  next_duty_start?: string | null;
  next_duty_timezone?: string | null;
  current_duty_end?: string | null;
  time_between_duties_minutes?: number | null;
  home_commute_minutes_each_way?: number | null;
  home_commute_source?: "preference" | "tomtom" | "tomtom_partial" | string | null;
  home_commute_minutes_to_home?: number | null;
  home_commute_minutes_to_airport?: number | null;
  home_commute_round_trip_minutes?: number | null;
  traffic_warnings?: string[] | null;
  minimum_useful_home_minutes?: number | null;
  useful_home_minutes?: number | null;
  hotel_available?: boolean | null;
  manual_review_reason?: string | null;
  [key: string]: unknown;
};

export type StayVsHomeDecision = {
  decision_key: string;
  decision_date: string;
  decision_type: "stay_vs_home" | string;
  state: StayVsHomeState;
  recommendation: StayVsHomeRecommendation;
  system_recommendation: StayVsHomeRecommendation;
  manual_override: StayVsHomeManualOverride | null;
  missing_inputs: string[];
  reasoning: StayVsHomeReasoning;
};

export type StayVsHomeDecisionResponse = {
  status: "ok";
  decision: StayVsHomeDecision;
};

export type AiAdvisorResult = {
  recommendation: StayVsHomeRecommendation;
  confidence: "low" | "medium" | "high" | string;
  summary: string;
  reasoning_points: string[];
  risks: string[];
  missing_inputs: string[];
  facts_used: string[];
};

export type AiAdvisorResponse = {
  status: "ok" | "unavailable" | "not_applicable" | string;
  decision_date: string;
  context_hash?: string | null;
  cache_status?: "hit" | "miss" | string;
  provider?: string;
  model?: string;
  created_at?: string;
  expires_at?: string;
  usage?: {
    input_tokens?: number | null;
    output_tokens?: number | null;
    total_tokens?: number | null;
  };
  rule_recommendation?: StayVsHomeRecommendation | null;
  advisor: AiAdvisorResult | null;
  agreement?: "agrees" | "disagrees" | "not_comparable" | string;
  decision_state?: "advisor_ready" | "advisor_unavailable" | "needs_review" | string;
  warnings: string[];
  reason?: string;
};

export class BackendApiError extends Error {
  status?: number;
  errors: string[];
  warnings: string[];

  constructor(message: string, options: { status?: number; errors?: string[]; warnings?: string[] } = {}) {
    super(message);
    this.name = "BackendApiError";
    this.status = options.status;
    this.errors = options.errors ?? [];
    this.warnings = options.warnings ?? [];
  }
}

export const normalizeBackendBaseUrl = (baseUrl: string): string =>
  baseUrl.trim().replace(/\/+$/, "");

export const isRenderBuild = () => process.env.EXPO_PUBLIC_FLIGHT_LIFE_HOSTING === "render";

function checkedBaseUrl(value: string) {
  if (process.env.EXPO_PUBLIC_FLIGHT_LIFE_LAB === "true") return "/api";
  if (cloudBuild()) return "/api";
  const base = normalizeBackendBaseUrl(value);
  if (isRenderBuild()) {
    try {
      const url = new URL(base);
      if (url.protocol === "https:" && url.hostname.endsWith(".ts.net") &&
          !url.username && !url.password && !url.search && !url.hash && url.pathname === "/api") {
        return url.origin + "/api";
      }
    } catch { /* Relative URLs must not send roster requests to the public frontend. */ }
    throw new BackendApiError("Enter the Pi's HTTPS Tailscale address ending in /api.");
  }
  return base;
}

export const getBackendBaseUrl = (): string =>
  cloudBuild() || process.env.EXPO_PUBLIC_FLIGHT_LIFE_LAB === "true" ? "/api" : isRenderBuild() ? "" : normalizeBackendBaseUrl(
    process.env.EXPO_PUBLIC_FLIGHT_LIFE_API_URL ?? DEFAULT_BACKEND_BASE_URL
  );

export const getConfiguredBackendBaseUrl = async (): Promise<string> => {
  if (cloudBuild() || process.env.EXPO_PUBLIC_FLIGHT_LIFE_LAB === "true") return "/api";
  const storedValue = await AsyncStorage.getItem(BACKEND_BASE_URL_STORAGE_KEY);
  return normalizeBackendBaseUrl(storedValue || getBackendBaseUrl());
};

export const saveBackendBaseUrl = async (baseUrl: string): Promise<string> => {
  if (cloudBuild()) return "/api";
  const normalizedBaseUrl = checkedBaseUrl(baseUrl);
  await AsyncStorage.setItem(BACKEND_BASE_URL_STORAGE_KEY, normalizedBaseUrl);
  return normalizedBaseUrl;
};

const requestBaseUrl = async (override?: string) =>
  checkedBaseUrl(override || await getConfiguredBackendBaseUrl());

export const fetchBackendHealth = async (
  baseUrl?: string,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<BackendHealthResult> => {
  const normalizedBaseUrl = await requestBaseUrl(baseUrl);
  const checkedAt = new Date().toISOString();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${normalizedBaseUrl}/health`, {
      method: "GET",
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        ok: false,
        baseUrl: normalizedBaseUrl,
        checkedAt,
        status: response.status,
        message: `HTTP ${response.status}`,
      };
    }

    const data = (await response.json()) as { message?: string; status?: string };
    return {
      ok: true,
      baseUrl: normalizedBaseUrl,
      checkedAt,
      status: response.status,
      message: data.message ?? (data.status === "ok" ? "Connected" : "Backend responded"),
    };
  } catch {
    return {
      ok: false,
      baseUrl: normalizedBaseUrl,
      checkedAt,
      message: "Backend unavailable",
    };
  } finally {
    clearTimeout(timeout);
  }
};

export const fetchSystemReadiness = async (baseUrl?: string): Promise<SystemReadinessResponse> => {
  const normalizedBaseUrl = await requestBaseUrl(baseUrl);
  const response = await fetch(`${normalizedBaseUrl}/system/readiness`);

  if (!response.ok) {
    throw new BackendApiError(`Readiness unavailable: HTTP ${response.status}`, {
      status: response.status,
      errors: [`HTTP ${response.status}`],
    });
  }

  return (await response.json()) as SystemReadinessResponse;
};

const requestSharedRoster = async <Result>(
  action: "preview" | "refresh",
  baseUrl?: string, confirmed = false
): Promise<Result> => {
  const url = await requestBaseUrl(baseUrl);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 65_000);
  try {
    const confirmQuery = cloudBuild() && confirmed && action === "refresh" ? "?confirmed=true" : "";
    const response = await fetch(`${url}/rosters/shared/${action}${confirmQuery}`, {
      method: "POST",
      signal: controller.signal,
    });
    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as { detail?: unknown } | null;
      const code = typeof payload?.detail === "string" ? payload.detail : "";
      const messages: Record<string, string> = {
        shared_roster_not_configured: "The backend needs a Flight desk credential.",
        shared_roster_invalid_url: "The backend has an invalid Flight desk URL.",
        shared_roster_upstream_rejected: "Flight desk rejected the roster request.",
        shared_roster_upstream_unavailable: "Flight desk is unavailable.",
        shared_roster_invalid_response: "Flight desk returned an invalid roster.",
        shared_roster_timeout: "Flight desk took too long to respond.",
        shared_roster_preview_only: "The backend is in preview mode.",
      };
      throw new BackendApiError(messages[code] ?? `Roster ${action} failed (HTTP ${response.status}).`, {
        status: response.status,
        errors: code ? [code] : [],
      });
    }
    return (await response.json()) as Result;
  } catch (error) {
    if (controller.signal.aborted) {
      throw new BackendApiError("The roster request timed out.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
};

export const previewSharedRoster = (baseUrl?: string) =>
  requestSharedRoster<SharedRosterPreview>("preview", baseUrl);

export const refreshSharedRoster = (baseUrl?: string, confirmed = false) =>
  requestSharedRoster<SharedRosterRefresh>("refresh", baseUrl, confirmed);

export const importRosterPdf = async (
  uploadFile: RosterUploadFile,
  baseUrl?: string
): Promise<RosterImportResponse> => {
  const normalizedBaseUrl = await requestBaseUrl(baseUrl);
  const formData = new FormData();

  if (uploadFile.file) {
    formData.append("file", uploadFile.file, uploadFile.name);
  } else {
    formData.append("file", {
      uri: uploadFile.uri,
      name: uploadFile.name,
      type: uploadFile.mimeType ?? "application/pdf",
    } as unknown as Blob);
  }

  const response = await fetch(`${normalizedBaseUrl}/rosters/import`, {
    method: "POST",
    body: formData,
  });
  const payload = await response.json();

  if (!response.ok) {
    const detail = payload?.detail as RosterImportErrorResponse | undefined;
    const errors = detail?.errors ?? [payload?.message ?? `HTTP ${response.status}`];
    const warnings = detail?.warnings ?? [];
    throw new BackendApiError(errors[0] ?? "Import failed", {
      status: response.status,
      errors,
      warnings,
    });
  }

  return payload as RosterImportResponse;
};

export const fetchRosterImportHistory = async (
  options: { limit?: number; baseUrl?: string } = {}
): Promise<RosterImportHistoryResponse> => {
  const normalizedBaseUrl = await requestBaseUrl(options.baseUrl);
  const params = new URLSearchParams();
  params.set("limit", String(options.limit ?? 10));
  const response = await fetch(`${normalizedBaseUrl}/rosters/imports?${params.toString()}`);

  if (!response.ok) {
    throw new BackendApiError(`Import history unavailable: HTTP ${response.status}`, {
      status: response.status,
      errors: [`HTTP ${response.status}`],
    });
  }

  return (await response.json()) as RosterImportHistoryResponse;
};

export const deleteRosterImportSourcePdf = async (
  importId: number,
  baseUrl?: string
): Promise<DeleteRosterImportSourcePdfResponse> => {
  const normalizedBaseUrl = await requestBaseUrl(baseUrl);
  const response = await fetch(`${normalizedBaseUrl}/rosters/imports/${importId}/source-pdf`, {
    method: "DELETE",
  });
  const payload = await response.json();

  if (!response.ok) {
    const detail = payload?.detail as string | { errors?: string[] } | undefined;
    const errors = typeof detail === "object" ? detail.errors ?? [] : [];
    throw new BackendApiError(
      errors[0] ?? (typeof detail === "string" ? detail : `HTTP ${response.status}`),
      {
        status: response.status,
        errors: errors.length > 0 ? errors : [typeof detail === "string" ? detail : `HTTP ${response.status}`],
      }
    );
  }

  return payload as DeleteRosterImportSourcePdfResponse;
};

export const fetchPreferences = async (baseUrl?: string): Promise<FlightLifePreferences> => {
  const normalizedBaseUrl = await requestBaseUrl(baseUrl);
  const response = await fetch(`${normalizedBaseUrl}/preferences`);

  if (!response.ok) {
    throw new BackendApiError(`Preferences unavailable: HTTP ${response.status}`, {
      status: response.status,
      errors: [`HTTP ${response.status}`],
    });
  }

  const payload = (await response.json()) as PreferencesResponse;
  return payload.preferences;
};

export const updatePreferences = async (
  preferences: PreferencesUpdate,
  baseUrl?: string
): Promise<FlightLifePreferences> => {
  const normalizedBaseUrl = await requestBaseUrl(baseUrl);
  const response = await fetch(`${normalizedBaseUrl}/preferences`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(preferences),
  });
  const payload = await response.json();

  if (!response.ok) {
    const detail = payload?.detail as { errors?: string[] } | undefined;
    const errors = detail?.errors ?? [payload?.message ?? `HTTP ${response.status}`];
    throw new BackendApiError(errors[0] ?? "Preferences update failed", {
      status: response.status,
      errors,
    });
  }

  return (payload as PreferencesResponse).preferences;
};

export const fetchNextSevenDaysSchedule = async (
  options: { startDate?: string; baseUrl?: string } = {}
): Promise<NextSevenDaysSchedule> => {
  const normalizedBaseUrl = await requestBaseUrl(options.baseUrl);
  const params = new URLSearchParams();
  if (options.startDate) {
    params.set("start_date", options.startDate);
  }
  const queryString = params.toString();
  const url = `${normalizedBaseUrl}/schedule/next-7-days${queryString ? `?${queryString}` : ""}`;
  const response = await fetch(url);

  if (!response.ok) {
    throw new BackendApiError(`Schedule unavailable: HTTP ${response.status}`, {
      status: response.status,
      errors: [`HTTP ${response.status}`],
    });
  }

  return (await response.json()) as NextSevenDaysSchedule;
};

export const fetchRosterCycleWeeks = async (
  options: { startDate: string; endDate: string }
): Promise<RosterCycleWeeks> => {
  const url = await requestBaseUrl();
  const params = new URLSearchParams({ start_date: options.startDate, end_date: options.endDate });
  const response = await fetch(`${url}/schedule/roster-cycle-weeks?${params}`);
  if (!response.ok) return {};
  const { weeks } = (await response.json()) as { weeks?: RosterCycleWeeks };
  return weeks ?? {};
};

export const fetchScheduleRange = async (
  options: { startDate: string; endDate: string; baseUrl?: string }
): Promise<ScheduleResponse> => {
  const normalizedBaseUrl = await requestBaseUrl(options.baseUrl);
  const params = new URLSearchParams();
  params.set("start_date", options.startDate);
  params.set("end_date", options.endDate);

  const response = await fetch(`${normalizedBaseUrl}/schedule?${params.toString()}`);

  if (!response.ok) {
    throw new BackendApiError(`Schedule unavailable: HTTP ${response.status}`, {
      status: response.status,
      errors: [`HTTP ${response.status}`],
    });
  }

  return (await response.json()) as ScheduleResponse;
};

export type BriefedCrew = {
  status: "available" | "unclear" | "not_found" | "unavailable";
  issued_at_utc: string | null;
  crew: { role: string; name: string }[];
};

export async function fetchBriefedCrew(id: number): Promise<BriefedCrew> {
  const base = await requestBaseUrl();
  const response = await fetch(`${base}/flights/${id}/briefed-crew`, { cache: "no-store" });
  if (!response.ok) throw new Error("Flight Desk unavailable");
  return response.json();
}

export async function fetchLayover(date: string): Promise<LayoverDetail> {
  const base = await requestBaseUrl();
  const response = await fetch(`${base}/layovers/${encodeURIComponent(date)}`, { cache: "no-store" });
  if (!response.ok) throw new Error("Layover details unavailable");
  return response.json();
}

async function layoverSettingsRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const base = await requestBaseUrl();
  const response = await fetch(`${base}/settings/${path}`, { ...init, cache: "no-store" });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const messages: Record<string, string> = {
      invalid_daggeld_pdf: "This PDF is not a supported MyKLM rate table.",
      daggeld_pdf_too_large: "The PDF is larger than 5 MB.",
      daggeld_preview_changed: "The table has changed. Preview the PDF again.",
      daggeld_replacement_required: "Confirm the same-date replacement first.",
      daggeld_station_not_found: "No sundries rate is saved for that station and date.",
      location_changed: "The location changed. Reopen Settings and try again.",
    };
    throw new Error(messages[body?.detail as string] ?? (response.status === 422 ? "Check the entered values." : "Layover Settings unavailable."));
  }
  return response.json();
}

export const fetchLayoverStations = () => layoverSettingsRequest<Record<string, LayoverStation>>("layover-locations");
export const fetchDaggeldTables = () => layoverSettingsRequest<{ effective_dates: string[] }>("daggeld");
type MealValues = { lunch: string; dinner: string };
const mealSettingsPut = (values: MealValues): RequestInit => ({
  method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(values),
});
export const fetchDaggeldMealTimes = () => layoverSettingsRequest<MealValues>("daggeld/meal-times");
export const saveDaggeldMealTimes = (clocks: MealValues) =>
  layoverSettingsRequest<MealValues>("daggeld/meal-times", mealSettingsPut(clocks));
export const saveDaggeldStationMeals = (date: string, station: string, amounts: MealValues) =>
  layoverSettingsRequest<MealValues>(`daggeld/${encodeURIComponent(date)}/stations/${encodeURIComponent(station)}/meals`, mealSettingsPut(amounts));
export const saveLayoverStation = (station: string, location: LayoverStation) =>
  layoverSettingsRequest<LayoverStation>(`layover-locations/${encodeURIComponent(station)}`, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(location),
  });

export function uploadDaggeldTable(file: RosterUploadFile, confirm?: DaggeldPreview) {
  const body = new FormData();
  if (file.file) body.append("file", file.file, file.name);
  else body.append("file", { uri: file.uri, name: file.name, type: file.mimeType ?? "application/pdf" } as unknown as Blob);
  if (confirm) {
    body.append("fingerprint", confirm.fingerprint);
    if (confirm.previous_fingerprint) body.append("previous_fingerprint", confirm.previous_fingerprint);
    if (confirm.action === "replace") body.append("replace", "true");
  }
  return layoverSettingsRequest<DaggeldPreview>(`daggeld/${confirm ? "confirm" : "preview"}`, { method: "POST", body });
}

export async function refreshFlightCdm(flightLegId: number, signal?: AbortSignal): Promise<FlightCdmResponse> {
  const base = await requestBaseUrl();
  const response = await fetch(`${base}/operations/flights/${flightLegId}/cdm`, {
    method: "POST", cache: "no-store", signal,
  });
  if (response.status === 404) return { status: "disabled" };
  if (!response.ok) return { status: "unavailable" };
  return response.json();
}

export async function readFlightCdmSnapshot(flightLegId: number, html: string, signal?: AbortSignal): Promise<FlightCdmResponse> {
  const base = await requestBaseUrl();
  const response = await fetch(`${base}/operations/flights/${flightLegId}/cdm/snapshot`, {
    method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" },
    body: html, cache: "no-store", signal,
  });
  if (!response.ok) return { status: "unavailable" };
  return response.json();
}

export const fetchFlightOperations = async (
  flightLegId: number,
  baseUrl?: string
): Promise<FlightOperationsResponse> => {
  const normalizedBaseUrl = await requestBaseUrl(baseUrl);
  const response = await fetch(`${normalizedBaseUrl}/operations/flights/${flightLegId}`, { cache: "no-store" });

  if (!response.ok) {
    throw new BackendApiError(`Operations unavailable: HTTP ${response.status}`, {
      status: response.status,
      errors: [`HTTP ${response.status}`],
    });
  }

  return (await response.json()) as FlightOperationsResponse;
};

type DecisionRequestOptions = {
  baseUrl?: string;
  includeTraffic?: boolean;
};

export const fetchStayVsHomeDecision = async (
  decisionDate: string,
  options: DecisionRequestOptions | string = {}
): Promise<StayVsHomeDecision> => {
  const baseUrl = typeof options === "string" ? options : options.baseUrl;
  const normalizedBaseUrl = await requestBaseUrl(baseUrl);
  const params = new URLSearchParams();
  if (typeof options !== "string" && options.includeTraffic) {
    params.set("include_traffic", "true");
  }
  const queryString = params.toString();
  const response = await fetch(
    `${normalizedBaseUrl}/decisions/stay-vs-home/${decisionDate}${queryString ? `?${queryString}` : ""}`
  );

  if (!response.ok) {
    throw new BackendApiError(`Decision unavailable: HTTP ${response.status}`, {
      status: response.status,
      errors: [`HTTP ${response.status}`],
    });
  }

  return ((await response.json()) as StayVsHomeDecisionResponse).decision;
};

export const overrideStayVsHomeDecision = async (
  decisionDate: string,
  choice: StayVsHomeChoice,
  options: DecisionRequestOptions | string = {}
): Promise<StayVsHomeDecision> => {
  const baseUrl = typeof options === "string" ? options : options.baseUrl;
  const normalizedBaseUrl = await requestBaseUrl(baseUrl);
  const params = new URLSearchParams();
  if (typeof options !== "string" && options.includeTraffic) {
    params.set("include_traffic", "true");
  }
  const queryString = params.toString();
  const response = await fetch(
    `${normalizedBaseUrl}/decisions/stay-vs-home/${decisionDate}/override${queryString ? `?${queryString}` : ""}`,
    {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ choice }),
    }
  );
  const payload = await response.json();

  if (!response.ok) {
    const detail = payload?.detail as { errors?: string[] } | undefined;
    const errors = detail?.errors ?? [payload?.message ?? `HTTP ${response.status}`];
    throw new BackendApiError(errors[0] ?? "Decision override failed", {
      status: response.status,
      errors,
    });
  }

  return (payload as StayVsHomeDecisionResponse).decision;
};

export const fetchStayVsHomeAdvisor = async (
  decisionDate: string,
  baseUrl?: string
): Promise<AiAdvisorResponse> => {
  const normalizedBaseUrl = await requestBaseUrl(baseUrl);
  const response = await fetch(`${normalizedBaseUrl}/decisions/stay-vs-home/${decisionDate}/advisor`, {
    method: "POST",
  });
  const payload = await response.json();

  if (!response.ok) {
    const detail = payload?.detail as { errors?: string[] } | undefined;
    const errors = detail?.errors ?? [payload?.message ?? `HTTP ${response.status}`];
    throw new BackendApiError(errors[0] ?? "AI advisor unavailable", {
      status: response.status,
      errors,
    });
  }

  return payload as AiAdvisorResponse;
};
