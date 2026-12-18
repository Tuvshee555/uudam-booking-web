import writeExcelFile, { type Row } from "write-excel-file/node";

import { BRAND } from "./brand";
import { STATE_LABELS, departuresExport, type DateState, type ExportLine, type ExportTrip } from "./departuresExport";

const STATE_COLORS: Record<DateState, string> = {
  open: "#D9F2D9", few: "#FFF1B8", full: "#F8C9C4", paused: "#E4E4E4", cancelled: "#E4E4E4",
};
const GREY = "#999999";
const ROW = 19;

export type Audience = "staff" | "public";
type Column = { title: string; width: number; cell: (line: ExportLine, textColor: string | undefined) => Row[number] };

/** One line per date: nothing wraps, a long hotel list is cut short, so every row is the same height. */
const short = (value: string, max: number) => (value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value);
const text = (value: string, textColor?: string): Row[number] => (value ? { value, textColor } : null);
const money = (value: number | null, textColor?: string): Row[number] =>
  value === null ? null : value === 0 ? { value: "Үнэгүй", textColor, align: "right" } : { value, type: Number, format: "#,##0", textColor };
const date = (day: string, textColor?: string): Row[number] =>
  day ? { value: new Date(`${day}T00:00:00Z`), type: Date, format: "yyyy-mm-dd", align: "left", textColor } : null;

/** What a customer reads for one date, in the website's words. */
function publicState(line: ExportLine): string {
  if (line.state === "full") return "Суудал дүүрсэн";
  const count = line.seatsLeft ? `${line.seatsLeft} суудал үлдсэн` : "";
  if (line.state === "few") return count ? `Цөөн · ${count}` : "Цөөн суудал";
  return count || "Захиалга нээлттэй";
}

function columnsFor(audience: Audience, lines: ExportLine[], siteUrl: string, withKind: boolean): Column[] {
  const staff = audience === "staff";
  const has = (test: (line: ExportLine) => unknown) => lines.some(test);
  return [
    { title: "Гарах өдөр", width: 13, cell: (line, color) => date(line.day, color) },
    { title: "Гараг", width: 10, cell: (line, color) => text(line.weekday, color) },
    { title: "Аялал", width: 60, cell: (line, color) => text(short(line.title, 66), color) },
    ...(withKind ? [{ title: "Төрөл", width: 18, cell: (line, color) => text(line.kindLabel, color) } as Column] : []),
    { title: "Төлөв", width: staff ? 16 : 24, cell: (line, color) => ({ value: staff ? STATE_LABELS[line.state] : publicState(line), backgroundColor: STATE_COLORS[line.state], textColor: color }) },
    ...(staff ? [{ title: "Суудал", width: 10, cell: (line, color) => (line.seatsTotal === null ? (line.seatsLeft === null ? null : { value: line.seatsLeft, type: Number, textColor: color }) : text(`${line.seatsLeft ?? "?"} / ${line.seatsTotal}`, color)) } as Column] : []),
    { title: "Том хүн ₮", width: 14, cell: (line, color) => (line.adult === null ? text("Үнэ лавлах", color) : money(line.adult, color)) },
    { title: "Хүүхэд ₮", width: 14, cell: (line, color) => money(line.child, color) },
    { title: "Нярай ₮", width: 12, cell: (line, color) => money(line.infant, color) },
    ...(has((line) => line.sale) ? [{ title: "Хямдарсан ₮", width: 15, cell: (line, color) => money(line.sale, color) } as Column] : []),
    ...(has((line) => line.regular) ? [{ title: "Хямдралгүй ₮", width: 15, cell: (line) => (line.regular === null ? null : { value: line.regular, type: Number, format: "#,##0", textColor: GREY, textDecoration: { strikethrough: true } }) } as Column] : []),
    { title: "Буцах өдөр", width: 13, cell: (line, color) => date(line.returnDay, color) },
    { title: "Хугацаа", width: 17, cell: (line, color) => text(line.duration, color) },
    { title: "Буудал", width: 46, cell: (line, color) => text(short(line.hotel, 52), color) },
    ...(staff ? [
      { title: "Өөр үнийн сонголт", width: 40, cell: (line, color) => text(short(line.options, 46), color) },
      { title: "Дутуу", width: 34, cell: (line, color) => text(line.missing, color) },
      { title: "Сайт дээр", width: 12, cell: (line, color) => text(line.visible ? "Харагдана" : "Нуусан", color) },
    ] as Column[] : []),
    { title: "Дэлгэрэнгүй", width: 62, cell: (line) => ({ value: `${siteUrl}${line.path}`, textColor: "#1155cc" }) },
  ];
}

const heading = (names: string[]): Row => names.map((value) => ({
  value, fontWeight: "bold" as const, textColor: "#ffffff", backgroundColor: BRAND.navyHex, alignVertical: "center" as const, height: 26,
}));
const banner = (value: string, span: number, style: Record<string, unknown>): Row =>
  [{ value, columnSpan: span, ...style }, ...Array.from({ length: span - 1 }, () => null)] as Row;

function lineSheet(name: string, lines: ExportLine[], about: string, audience: Audience, siteUrl: string, withKind = false) {
  const columns = columnsFor(audience, lines, siteUrl, withKind);
  const data: Row[] = [
    banner(about, columns.length, { fontWeight: "bold", fontSize: 13, height: 24, alignVertical: "center" }),
    heading(columns.map((column) => column.title)),
  ];
  let month = "";
  for (const line of lines) {
    // A band above each month, so a long list is read month by month.
    if (line.day.slice(0, 7) !== month) {
      month = line.day.slice(0, 7);
      data.push(banner(`${month.slice(0, 4)} оны ${Number(month.slice(5))} сар`, columns.length, { fontWeight: "bold", backgroundColor: "#E8EEF6", height: 22, alignVertical: "center" }));
    }
    const color = !line.visible || line.state === "cancelled" || line.state === "paused" ? GREY : undefined;
    data.push(columns.map((column, index) => {
      const cell = column.cell(line, color);
      return cell && typeof cell === "object" ? { ...cell, alignVertical: "center" as const, ...(index === 0 ? { height: ROW } : {}) } : cell;
    }));
  }
  return { data, sheet: name, columns: columns.map((column) => ({ width: column.width })), stickyRowsCount: 2, stickyColumnsCount: 3, orientation: "landscape" as const };
}

/**
 * The «Бүх аялал» file: direct flights, land + flight and the rest. Staff also get seats, price choices, what is
 * hidden and a sheet of what is missing; the public file carries only what the website itself shows.
 */
export async function departuresExportFile(trips: ExportTrip[], siteUrl: string, now: number, audience: Audience = "staff", note = "") {
  const report = departuresExport(trips, now);
  const about = [`${BRAND.name} — бүх аялал`, `${report.today}-ны байдлаар`, note].filter(Boolean).join(" · ");
  const sheets = [
    lineSheet("Шууд нислэг", report.direct, about, audience, siteUrl),
    lineSheet("Газар нислэг хосолсон", report.land, about, audience, siteUrl),
    lineSheet("Бусад аялал", report.other, about, audience, siteUrl, true),
    ...(audience === "staff" ? [{
      sheet: "Дутуу мэдээлэл",
      stickyRowsCount: 1,
      columns: [66, 22, 12, 100, 62].map((width) => ({ width })),
      data: [
        heading(["Аялал", "Төрөл", "Сайт дээр", "Юу дутуу", "Дэлгэрэнгүй"]),
        ...report.missing.map((line): Row => [
          { value: short(line.title, 72), height: ROW }, { value: line.kindLabel }, { value: line.visible ? "Харагдана" : "Нуусан" },
          { value: line.missing }, { value: `${siteUrl}${line.path}`, textColor: "#1155cc" },
        ]),
      ] as Row[],
    }] : []),
  ];
  // A named font: with none set, Excel on some computers falls back to one that spaces Cyrillic letters apart.
  const buffer = await writeExcelFile(sheets, { fontFamily: "Arial", fontSize: 11 }).toBuffer();
  return { buffer, filename: `${BRAND.key}-buh-ayalal-${report.today}.xlsx`, report };
}
