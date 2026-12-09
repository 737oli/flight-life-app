import { describe, expect, it, jest, beforeEach } from "@jest/globals";

import {
  BackendApiError,
  deleteRosterImportSourcePdf,
  fetchBackendHealth,
  fetchScheduleRange,
  fetchStayVsHomeDecision,
  fetchSystemReadiness,
  getBackendBaseUrl,
  normalizeBackendBaseUrl,
  overrideStayVsHomeDecision,
  previewSharedRoster,
  refreshFlightCdm,
  readFlightCdmSnapshot,
} from "@/services/backendApi";

jest.mock("@react-native-async-storage/async-storage", () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

const mockFetch = jest.fn() as jest.MockedFunction<typeof fetch>;
global.fetch = mockFetch;

const jsonResponse = (body: unknown, options: { ok?: boolean; status?: number } = {}) => ({
  ok: options.ok ?? true,
  status: options.status ?? 200,
  json: jest.fn(async () => body),
}) as unknown as Response;

describe("backendApi", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  it("uses a separate no-store POST for a manual CDM request", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ status: "rate_limited" }));
    const { signal } = new AbortController();
    await expect(refreshFlightCdm(42, signal)).resolves.toEqual({ status: "rate_limited" });
    expect(mockFetch).toHaveBeenCalledWith(expect.stringMatching(/\/operations\/flights\/42\/cdm$/),
      { method: "POST", cache: "no-store", signal });
    mockFetch.mockResolvedValueOnce(jsonResponse({}, { ok: false, status: 404 }));
    await expect(refreshFlightCdm(42)).resolves.toEqual({ status: "disabled" });
  });

  it("sends a pasted CDM result as plain text to the selected leg only", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ status: "unverified_context" }));
    const html = "<div>Synthetic result</div>";
    await expect(readFlightCdmSnapshot(42, html)).resolves.toEqual({ status: "unverified_context" });
    expect(mockFetch).toHaveBeenCalledWith(expect.stringMatching(/\/42\/cdm\/snapshot$/), expect.objectContaining({
      method: "POST", headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: html, cache: "no-store",
    }));
  });

  it("normalizes configured backend base URLs", () => {
    expect(normalizeBackendBaseUrl(" http://127.0.0.1:8010/// ")).toBe("http://127.0.0.1:8010");
  });

  it("pins scenario lab requests to its own origin even with an explicit URL override", async () => {
    process.env.EXPO_PUBLIC_FLIGHT_LIFE_LAB = "true";
    try {
      expect(getBackendBaseUrl()).toBe("/api");
      mockFetch.mockResolvedValueOnce(jsonResponse({status: "ok"}));
      await fetchBackendHealth("https://unrelated.example/api");
      expect(mockFetch).toHaveBeenCalledWith("/api/health", expect.anything());
    } finally { delete process.env.EXPO_PUBLIC_FLIGHT_LIFE_LAB; }
  });

  it("makes no hosted roster requests until a private HTTPS API is configured", async () => {
    process.env.EXPO_PUBLIC_FLIGHT_LIFE_HOSTING = "render";
    try {
      expect(getBackendBaseUrl()).toBe("");
      for (const url of [undefined, "/api", "http://pi.example.ts.net/api",
        "https://pi.example.ts.net.evil.example/api", "https://flight-life.onrender.com/api"]) {
        await expect(previewSharedRoster(url)).rejects.toThrow("Tailscale");
      }
      expect(mockFetch).not.toHaveBeenCalled();
      mockFetch.mockResolvedValueOnce(jsonResponse({ status: "ok" }));
      expect((await fetchBackendHealth("https://pi.example.ts.net/api/")).ok).toBe(true);
      expect(mockFetch).toHaveBeenCalledWith("https://pi.example.ts.net/api/health", expect.anything());
    } finally {
      delete process.env.EXPO_PUBLIC_FLIGHT_LIFE_HOSTING;
    }
  });

  it("requests the Flight desk preview through the configured backend", async () => {
    const preview = { period: { start: "2026-11-30", end: "2027-01-24" }, dates: [] };
    mockFetch.mockResolvedValueOnce(jsonResponse(preview));

    await expect(previewSharedRoster("/api")).resolves.toEqual(preview);
    expect(mockFetch).toHaveBeenCalledWith(
      "/api/rosters/shared/preview",
      expect.objectContaining({ method: "POST" })
    );
  });

  it("reports a missing Flight desk credential from the backend", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse(
      { detail: "shared_roster_not_configured" },
      { ok: false, status: 503 }
    ));

    await expect(previewSharedRoster("/api")).rejects.toMatchObject({
      status: 503,
      message: "The backend needs a Flight desk credential.",
    });
  });

  it("fetches system readiness from the normalized backend URL", async () => {
    const readiness = {
      status: "ok",
      readiness: "ready",
      generated_at: "2026-05-24T10:15:00Z",
      providers: [],
      warnings: [],
    };
    mockFetch.mockResolvedValueOnce(jsonResponse(readiness));

    const result = await fetchSystemReadiness("http://api.test///");

    expect(mockFetch).toHaveBeenCalledWith("http://api.test/system/readiness");
    expect(result).toBe(readiness);
  });

  it("throws a typed error when system readiness returns an HTTP error", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ detail: "unavailable" }, { ok: false, status: 503 }));

    await expect(fetchSystemReadiness("http://api.test")).rejects.toMatchObject({
      name: "BackendApiError",
      status: 503,
      errors: ["HTTP 503"],
    } satisfies Partial<BackendApiError>);
  });

  it("returns an offline health result when the backend cannot be reached", async () => {
    mockFetch.mockRejectedValueOnce(new Error("network down"));

    const result = await fetchBackendHealth("http://api.test", 25);

    expect(result).toMatchObject({
      ok: false,
      baseUrl: "http://api.test",
      message: "Backend unavailable",
    });
  });

  it("deletes roster import source PDFs through the backend endpoint", async () => {
    const payload = {
      status: "ok",
      import: {
        id: 7,
        source_filename: "synthetic-roster.pdf",
        source_pdf: {
          state: "deleted",
          label: "Source PDF deleted",
          can_delete: false,
          deleted_at: "2026-05-24T10:15:00Z",
        },
      },
    };
    mockFetch.mockResolvedValueOnce(jsonResponse(payload));

    const result = await deleteRosterImportSourcePdf(7, "http://api.test///");

    expect(mockFetch).toHaveBeenCalledWith("http://api.test/rosters/imports/7/source-pdf", {
      method: "DELETE",
    });
    expect(result).toBe(payload);
  });

  it("throws a typed error when source PDF deletion fails", async () => {
    mockFetch.mockResolvedValueOnce(jsonResponse({ detail: "roster_import_not_found" }, { ok: false, status: 404 }));

    await expect(deleteRosterImportSourcePdf(999, "http://api.test")).rejects.toMatchObject({
      name: "BackendApiError",
      status: 404,
      errors: ["roster_import_not_found"],
    } satisfies Partial<BackendApiError>);
  });

  it("fetches a date-range schedule from the normalized backend URL", async () => {
    const payload = {
      status: "ok",
      generated_at: "2026-05-31T10:00:00Z",
      start_date: "2026-05-31",
      end_date: "2026-06-21",
      last_import: null,
      days: [],
    };
    mockFetch.mockResolvedValueOnce(jsonResponse(payload));

    const result = await fetchScheduleRange({
      baseUrl: "http://api.test///",
      startDate: "2026-05-31",
      endDate: "2026-06-21",
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://api.test/schedule?start_date=2026-05-31&end_date=2026-06-21"
    );
    expect(result).toBe(payload);
  });

  it("can request traffic-aware stay-vs-home decisions", async () => {
    const payload = {
      status: "ok",
      decision: {
        decision_key: "2026-05-21:stay-vs-home",
        decision_date: "2026-05-21",
        decision_type: "stay_vs_home",
        state: "recommended",
        recommendation: "go_home",
        system_recommendation: "go_home",
        manual_override: null,
        missing_inputs: [],
        reasoning: {
          home_commute_source: "tomtom",
        },
      },
    };
    mockFetch.mockResolvedValueOnce(jsonResponse(payload));

    const result = await fetchStayVsHomeDecision("2026-05-21", {
      baseUrl: "http://api.test///",
      includeTraffic: true,
    });

    expect(mockFetch).toHaveBeenCalledWith(
      "http://api.test/decisions/stay-vs-home/2026-05-21?include_traffic=true"
    );
    expect(result).toBe(payload.decision);
  });

  it("can request traffic-aware decision override responses", async () => {
    const payload = {
      status: "ok",
      decision: {
        decision_key: "2026-05-21:stay-vs-home",
        decision_date: "2026-05-21",
        decision_type: "stay_vs_home",
        state: "overridden",
        recommendation: "stay_outstation",
        system_recommendation: "go_home",
        manual_override: {
          choice: "stay_outstation",
          status: "confirmed",
        },
        missing_inputs: [],
        reasoning: {
          home_commute_source: "tomtom",
        },
      },
    };
    mockFetch.mockResolvedValueOnce(jsonResponse(payload));

    const result = await overrideStayVsHomeDecision(
      "2026-05-21",
      "stay_outstation",
      {
        baseUrl: "http://api.test///",
        includeTraffic: true,
      }
    );

    expect(mockFetch).toHaveBeenCalledWith(
      "http://api.test/decisions/stay-vs-home/2026-05-21/override?include_traffic=true",
      {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ choice: "stay_outstation" }),
      }
    );
    expect(result).toBe(payload.decision);
  });
});
