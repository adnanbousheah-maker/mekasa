import "server-only";

export interface OpenSlot {
  timeOfDay: string;
  slotAt: string;
  status: "due" | "late";
}

export interface MonthlyCountDue {
  id: string;
  scope: "stock" | "raw";
  locationKind: string;
  locationName: string;
  timeOfDay: string;
  done: boolean;
  // جرد كل يوم (المواد الأولية بالمصنع)، مش بس آخر الشهر
  everyDay: boolean;
}

export interface MonthlyCountRow {
  id: string;
  scope: string;
  time_of_day: string;
  done: boolean | null;
  every_day: boolean | null;
  location_kind: string;
  location_name: string;
}

/** الجرد الشهري (واليومي للمواد) اللي على هالموظف حسب أدواره. */
export function monthlyForRoles(rows: MonthlyCountRow[], roles: readonly string[]): MonthlyCountDue[] {
  return rows.flatMap((m) => {
    const scope = m.scope === "raw" ? "raw" : "stock";
    const mine =
      scope === "raw" || m.location_kind === "factory"
        ? roles.includes("storekeeper")
        : m.location_kind === "packaging"
          ? roles.includes("packaging_keeper")
          : roles.includes("branch_staff");
    if (!mine) return [];
    return [
      {
        id: m.id,
        scope,
        locationKind: m.location_kind,
        locationName: m.location_name,
        timeOfDay: m.time_of_day,
        done: m.done ?? false,
        everyDay: m.every_day ?? false,
      } satisfies MonthlyCountDue,
    ];
  });
}
