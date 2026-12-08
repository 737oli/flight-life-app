import { getHostedCache, setHostedCache, checkSession, getAccess, signOut, apiFetch, advisorAvailable } from "../hostedSession";

const storage = new Map<string, string>();
beforeEach(() => {
  process.env.EXPO_PUBLIC_FLIGHT_LIFE_CLOUD = "true";
  storage.clear();
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
    removeItem: (key: string) => storage.delete(key),
  } });
  global.fetch = jest.fn().mockImplementation(async () => Response.json({ owner: "test-owner", dataset: "synthetic" }));
});
afterEach(() => { delete process.env.EXPO_PUBLIC_FLIGHT_LIFE_CLOUD; });

it("keeps an authenticated snapshot through network loss but not an explicit rejection", async () => {
  await checkSession();
  setHostedCache("planned");
  (global.fetch as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  await checkSession();
  expect(getAccess().mode).toBe("offline");
  expect(getHostedCache()).toBe("planned");
  await checkSession();
  (global.fetch as jest.Mock).mockResolvedValueOnce(new Response(null, {status: 401}));
  await apiFetch("/api/preferences");
  expect(getAccess().mode).toBe("locked");
  expect(getHostedCache()).toBeNull();
});

it("does not restore QA information after cutover or sign back in after an offline logout", async () => {
  await checkSession();
  setHostedCache("synthetic");
  expect(advisorAvailable(getAccess())).toBe(false);
  (global.fetch as jest.Mock).mockResolvedValueOnce(Response.json({ owner: "test-owner", dataset: "roster" }));
  await checkSession();
  expect(advisorAvailable(getAccess())).toBe(true);
  expect(getHostedCache()).toBeNull();
  (global.fetch as jest.Mock).mockRejectedValue(new Error("offline"));
  await signOut();
  expect(advisorAvailable(getAccess())).toBe(false);
  await checkSession();
  expect(getAccess().mode).toBe("locked");
  expect(getHostedCache()).toBeNull();
});

it("locks actions on a dropped connection and clears prior site caches on sign-out", async () => {
  await checkSession();
  storage.set("flightLife.nextSevenDaysSchedule", "old schedule");
  setHostedCache("planned");
  setHostedCache("full agenda", "agenda");
  (global.fetch as jest.Mock).mockRejectedValueOnce(new Error("offline"));
  await expect(apiFetch("/api/preferences")).rejects.toThrow("offline");
  expect(getAccess().mode).toBe("offline");
  expect(getHostedCache()).toBe("planned");
  expect(getHostedCache("agenda")).toBe("full agenda");
  await signOut();
  expect(storage.has("flightLife.nextSevenDaysSchedule")).toBe(false);
  expect(getHostedCache()).toBeNull();
  expect(getHostedCache("agenda")).toBeNull();
});

it("opens cached data before a cold session response and locks on rejection", async () => {
  await checkSession();
  setHostedCache("planned");
  setHostedCache("full agenda", "agenda");
  const startup = jest.isolateModulesAsync(async () => {
    const fresh = await import("../hostedSession");
    let respond!: (response: Response) => void;
    (global.fetch as jest.Mock).mockImplementationOnce(() =>
      new Promise<Response>(resolve => { respond = resolve; }));
    const pending = fresh.checkSession();
    expect(fresh.getAccess().mode).toBe("offline");
    expect(fresh.getHostedCache()).toBe("planned");
    expect(fresh.getHostedCache("agenda")).toBe("full agenda");
    await expect(fresh.apiFetch("/api/preferences", {method: "PATCH"})).rejects.toThrow("Session required");
    respond(new Response(null, {status: 401}));
    await pending;
    expect(fresh.getAccess().mode).toBe("locked");
    expect(fresh.getHostedCache()).toBeNull();
    expect(fresh.getHostedCache("agenda")).toBeNull();
  });
  await startup;
});
