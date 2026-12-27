// Dashboard chunk preload order: calendar first (reported slow to open),
// then the most-used views; current view excluded.
export function portalPreloadOrder(views: string[], current: string): string[] {
  const priority = ["calendar", "home", "notifications", "learners", "marks", "timetable", "reports", "analysis"];
  return [...views].filter((v) => v !== current).sort((a, b) => {
    const ai = priority.indexOf(a), bi = priority.indexOf(b);
    return (ai < 0 ? 99 : ai) - (bi < 0 ? 99 : bi);
  });
}
