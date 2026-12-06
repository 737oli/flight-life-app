const weekMs = 7 * 24 * 60 * 60 * 1000;

export function groupDaysByWeek<T extends { date: string }>(days: T[], cycleWeeks: Record<string, number> = {}) {
  const groups = new Map<string, { key: string; label: string; days: T[] }>();
  for (const day of days) {
    const monday = new Date(`${day.date}T00:00:00Z`);
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    const key = monday.toISOString().slice(0, 10);
    const existing = groups.get(key);
    if (existing) {
      existing.days.push(day);
      continue;
    }

    // The Thursday determines the ISO week-year, even when Monday is in December.
    const thursday = new Date(monday);
    thursday.setUTCDate(thursday.getUTCDate() + 3);
    const yearStart = Date.UTC(thursday.getUTCFullYear(), 0, 1);
    const week = 1 + Math.floor((thursday.getTime() - yearStart) / weekMs);
    const cycleWeek = cycleWeeks[key];
    const cycleLabel = Number.isInteger(cycleWeek) && cycleWeek >= 1 && cycleWeek <= 53 ? ` · Cycle week ${cycleWeek}` : "";
    groups.set(key, { key, label: `Week ${week}${cycleLabel}`, days: [day] });
  }
  return [...groups.values()];
}
