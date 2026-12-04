export function watchCrew<T>(request: Promise<T>, show: (value: T) => void, unavailable: () => void) {
  let current = true;
  void request.then(value => { if (current) show(value); }, () => { if (current) unavailable(); });
  return () => { current = false; };
}

export function groupCrew(crew: { role: string; name: string }[]) {
  const groups = new Map<string, string[]>();
  for (const { role, name } of crew) {
    if (!groups.has(role)) groups.set(role, []);
    groups.get(role)!.push(name);
  }
  return Array.from(groups.entries());
}
