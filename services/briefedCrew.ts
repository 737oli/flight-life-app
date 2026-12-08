export function watchCrew<T>(request: Promise<T>, show: (value: T) => void, unavailable: () => void) {
  let current = true;
  void request.then(value => { if (current) show(value); }, () => { if (current) unavailable(); });
  return () => { current = false; };
}

export function groupCrew(crew: { role: string; name: string }[]) {
  const groups = new Map<string, string[]>();
  for (const { role, name } of crew) {
    if (!groups.has(role)) groups.set(role, []);
    const parts = name.split(",").map(part => part.trim());
    groups.get(role)!.push(parts.length > 1 && parts.length <= 3 && parts.every(Boolean)
      ? parts.reverse().join(" ")
      : name);
  }
  return Array.from(groups.entries());
}

export function crewRoleIcon(role: string) {
  switch (role.trim().toUpperCase().replace(/\s+/g, " ")) {
    case "CAPTAIN": case "CPT": case "COMMANDER":
    case "FIRST OFFICER": case "FO": case "F/O": case "COPILOT":
      return "pilot";
    case "PURSER": case "SENIOR PURSER": case "SCCM":
      return "purser";
    case "CABIN CREW": case "CABIN ATTENDANT": case "FLIGHT ATTENDANT": case "CA": case "CC":
      return "cabin";
    default:
      return "other";
  }
}
