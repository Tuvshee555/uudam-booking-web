import writeExcelFile, { type Row } from "write-excel-file/node";

import { BRAND } from "./brand";
import { KIND_LABELS, departuresExport, type DateState, type ExportLine, type ExportTrip, type TravelKind } from "./departuresExport";

const KIND_COLORS: Record<TravelKind, [string, string]> = {
  direct: ["#DCEBFB", "#1F5FA8"], land_flight: ["#E9E0F7", "#6A3FA0"], land: ["#F6E5D3", "#95561B"], cruise: ["#D8F0EE", "#17635C"], none: ["#EEEEEE", "#666666"],
};
const STATE_COLORS: Record<DateState, [string, string]> = {
  open: ["#BFE8BF", "#1C5E20"], few: ["#FFE795", "#6B5200"], full: ["#F4B6AE", "#8E1B10"],
};
const LEGEND = "Ногоон = суудалтай   ·   Шар = цөөн суудал   ·   Улаан = дүүрсэн";

const MIDDLE = { align: "center" as const, alignVertical: "center" as const };
/** The line under each trip, and the gap between two dates. */
const UNDER = { bottomBorderStyle: "medium" as const, bottomBorderColor: "#8AA0BC" };
const GAP = { leftBorderStyle: "medium" as const, leftBorderColor: "#FFFFFF" };

const short = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);
/** A merged cell and the empty ones it covers. */
const merged = (value: string, span: number, style: Record<string, unknown>): Row =>
  [{ value, columnSpan: span, alignVertical: "center", ...style }, ...Array.from({ length: span - 1 }, () => null)] as Row;

/** A trip takes two rows: its dates, and under each date the seats. */
function tripRows(trip: ExportLine, columns: number): Row[] {
  const [kindBack, kindText] = KIND_COLORS[trip.kind];
  const dates: Row = trip.dates.map((date) => {
    const [backgroundColor, textColor] = STATE_COLORS[date.state];
    return {
      value: new Date(`${date.day}T00:00:00Z`), type: Date, format: 'mm"/"dd', backgroundColor, textColor, fontWeight: "bold", fontSize: 13,
      align: "center", alignVertical: "bottom", ...GAP, ...(date.state === "full" ? { textDecoration: { strikethrough: true } } : {}),
    };
  });
  const notes: Row = trip.dates.map((date, index) => {
    const [backgroundColor, textColor] = STATE_COLORS[date.state];
    return { value: date.note, backgroundColor, textColor, fontSize: 9, align: "center", alignVertical: "top", ...GAP, ...UNDER, ...(index === 0 ? { height: 17 } : {}) };
  });
  const rest: Row = Array.from({ length: columns - trip.dates.length }, () => ({ value: "", ...UNDER }));
  return [
    [
      { value: KIND_LABELS[trip.kind], rowSpan: 2, backgroundColor: kindBack, textColor: kindText, fontWeight: "bold", height: 21, ...MIDDLE, ...UNDER },
      { value: short(trip.title, 84), rowSpan: 2, alignVertical: "center", ...UNDER },
      ...dates,
    ],
    [null, null, ...notes, ...rest],
  ];
}

/**
 * The «Бүх аялал» file, the same for customers and staff: one sheet, grouped by place, a trip to a line with
 * its dates going right. `freezeNames` keeps the trip names in view while scrolling; on a phone the frozen
 * columns would be wider than the screen and nothing could be scrolled.
 */
export async function departuresExportFile(trips: ExportTrip[], now: number, note = "", freezeNames = true) {
  const report = departuresExport(trips, now);
  const columns = Math.max(3, ...report.places.flatMap((place) => place.trips.map((trip) => trip.dates.length)));
  const width = columns + 2;
  const header = { fontWeight: "bold", textColor: "#ffffff", backgroundColor: BRAND.navyHex, height: 24 };
  const data: Row[] = [
    [{ value: [`${BRAND.name} — бүх аялал`, `${report.today}-ны байдлаар`, note].filter(Boolean).join("   ·   "), fontWeight: "bold", fontSize: 13, height: 24, alignVertical: "center" }],
    [{ value: "Өнгөний тайлбар:", fontWeight: "bold", alignVertical: "center", height: 22 }, { value: LEGEND, alignVertical: "center" }],
    [...merged("Төрөл", 1, header), ...merged("Аялал", 1, header), ...merged("Гарах өдрүүд  →", columns, header)],
  ];
  for (const place of report.places) {
    data.push(merged(place.label.toUpperCase(), width, { fontWeight: "bold", fontSize: 15, backgroundColor: "#C9D8EA", height: 30 }));
    for (const trip of place.trips) data.push(...tripRows(trip, columns));
  }
  if (!report.places.length) data.push([{ value: "Одоогоор гарах өдөр алга" }]);

  // A named font: with none set, Excel on some computers falls back to one that spaces Cyrillic letters apart.
  const buffer = await writeExcelFile([{
    data, sheet: "Бүх аялал", columns: [18, 76, ...Array(columns).fill(11)].map((size: number) => ({ width: size })),
    stickyRowsCount: 3, ...(freezeNames ? { stickyColumnsCount: 2 } : {}), showGridLines: false, orientation: "landscape" as const,
  }], { fontFamily: "Arial", fontSize: 11 }).toBuffer();
  return { buffer, filename: `${BRAND.key}-buh-ayalal-${report.today}.xlsx`, report };
}
