export type PricingGroup = Record<string, unknown>;
export type PricingDateRow = { groupIndex: number; date: string };

// Older rows embed the age in their name as well as in age_range.
export function passengerName(group: PricingGroup): string {
  const label = String(group.label || "").trim();
  const age = String(group.age_range || "").trim();
  return age && label.endsWith(` ${age}`) ? label.slice(0, -age.length).trimEnd() : label;
}

export function passengerPricingRows(group: PricingGroup): PricingGroup[] {
  if (Array.isArray(group.passenger_prices) && group.passenger_prices.length) {
    return group.passenger_prices.map((value) => value && typeof value === "object" ? { ...value } : {});
  }
  return [
    ...(typeof group.child_price === "number" ? [{ label: "Хүүхэд", age_range: group.child_age || "", price: group.child_price, currency: group.currency || "MNT" }] : []),
    ...(typeof group.infant_price === "number" ? [{ label: "Нярай", age_range: group.infant_age || "", price: group.infant_price, currency: group.currency || "MNT" }] : []),
  ];
}


export function pricingDates(group: PricingGroup): string[] {
  const values = [group.date_keys, group.dates, group.display_dates].flatMap((value) => Array.isArray(value) ? value : []);
  const iso = [...new Set(values.map((value) => String(value).match(/^\d{4}-\d{2}-\d{2}/)?.[0] || "").filter(Boolean))];
  return iso.length ? iso : [...new Set((Array.isArray(group.dates) ? group.dates : []).map(String).filter(Boolean))];
}

export function pricingDateRows(groups: readonly PricingGroup[]): PricingDateRow[] {
  return groups.flatMap((group, groupIndex) => {
    const dates = pricingDates(group);
    return (dates.length ? dates : [""]).map((date) => ({ groupIndex, date }));
  });
}

/**
 * A date has one price box on the site. With several hotels or packages it holds the cheapest one's fares, as the bot
 * quotes it: writing whichever option was just edited put a dearer hotel's price on the date (2026-12-18).
 */
export function cheapestOnDate<T extends PricingGroup>(groups: readonly T[], date: string): T | null {
  const onDate = groups.filter((group) => pricingDates(group).includes(date));
  const priced = onDate.filter((group) => typeof group.adult_price === "number" && group.adult_price > 0);
  return priced.sort((left, right) => Number(left.adult_price) - Number(right.adult_price))[0] ?? onDate[0] ?? null;
}

// Editing one date must not change the other departures that shared its old fare.
export function patchPricingDate<T extends PricingGroup>(groups: readonly T[], row: PricingDateRow, patch: Partial<T>): T[] {
  const group = groups[row.groupIndex];
  if (!group) return [...groups];
  const dates = pricingDates(group);
  if (dates.length < 2 || !row.date) {
    return groups.map((value, index) => index === row.groupIndex ? { ...value, ...patch } : value);
  }
  const remainingDates = dates.filter((date) => date !== row.date);
  const selected = { ...group, dates: [row.date], date_keys: [row.date], display_dates: [row.date], ...patch };
  delete selected.id;
  return groups.flatMap((value, index) => index !== row.groupIndex ? [value] : [
    { ...group, dates: remainingDates, date_keys: remainingDates, display_dates: remainingDates },
    selected,
  ]);
}

export function reconcilePricingDates(current: readonly string[], before: readonly PricingGroup[], after: readonly PricingGroup[]): string[] {
  const oldDates = new Set(before.flatMap(pricingDates));
  const newDates = new Set(after.flatMap(pricingDates));
  return [...new Set([...current.filter((date) => !oldDates.has(date) || newDates.has(date)), ...newDates])];
}

export function renamePricingDate(groups: readonly PricingGroup[], from: string, to: string): PricingGroup[] {
  return groups.flatMap((group) => {
    if (!pricingDates(group).includes(from)) return [group];
    return patchPricingDate([group], { groupIndex: 0, date: from }, { dates: [to], date_keys: [to], display_dates: [to] });
  });
}

// Two price groups are the same "option" when they sell the same package in the
// same hotel under the same name; a trip with hotel or package choices prices
// each option separately, so a bulk fare must never cross between them.
// Imported rows are labelled with their own date ("2026-10-26"), which says nothing about the option.
const DATE_LABEL = /\d{4}-\d{2}-\d{2}|\d{1,2}\s*(?:-р\s*)?сар/i;
const optionName = (group: PricingGroup) => {
  const label = String(group.label ?? "").trim();
  return DATE_LABEL.test(label) ? "" : label;
};
const optionKey = (group: PricingGroup) => [group.package_id, group.hotel, optionName(group)].map((value) => String(value ?? "").trim()).join("|");

export function sameOptionDates(groups: readonly PricingGroup[], source: PricingGroup): string[] {
  return [...new Set(groups.filter((group) => optionKey(group) === optionKey(source)).flatMap(pricingDates))];
}

/** Copy `fares` onto every group that is the same option as `source`, leaving other options untouched. */
export function applyFaresToSameOption<T extends PricingGroup>(groups: readonly T[], source: PricingGroup, fares: PricingGroup): T[] {
  return groups.map((group) => optionKey(group) === optionKey(source)
    ? { ...group, ...fares, passenger_prices: (Array.isArray(fares.passenger_prices) ? fares.passenger_prices : []).map((row: unknown) => ({ ...(row as PricingGroup) })) }
    : group);
}
