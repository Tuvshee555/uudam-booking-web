import writeExcelFile, { type Row } from "write-excel-file/node";

import { BRAND } from "./brand";
import { STATE_LABELS, departuresExport, type DateState, type ExportLine, type ExportTrip } from "./departuresExport";

const STATE_COLORS: Record<DateState, string> = {
  open: "#D9F2D9", few: "#FFF1B8", full: "#F8C9C4", paused: "#E4E4E4", cancelled: "#E4E4E4",
};
const GREY = "#999999";

const heading = (names: string[]): Row =>
  names.map((value) => ({ value, fontWeight: "bold" as const, textColor: "#ffffff", backgroundColor: BRAND.navyHex, wrap: true, alignVertical: "center" as const }));

function lineSheet(name: string, lines: ExportLine[], siteUrl: string, withKind = false) {
  const columns: Array<[string, number]> = [
    ["Гарах өдөр", 12], ["Гараг", 10], ["Буцах өдөр", 12], ["Аялал", 52], ...(withKind ? [["Төрөл", 18] as [string, number]] : []),
    ["Хугацаа", 16], ["Төлөв", 14], ["Үлдсэн суудал", 10], ["Нийт суудал", 9], ["Том хүн ₮", 13], ["Хүүхэд ₮", 13], ["Нярай ₮", 11],
    ["Хямдралтай үнэ ₮", 13], ["Өөр үнийн сонголт", 30], ["Буудал", 34], ["Сайт дээр", 11], ["Дутуу", 24], ["Холбоос", 56],
  ];
  const data: Row[] = [
    heading(columns.map(([label]) => label)),
    ...lines.map((line): Row => {
      const textColor = !line.visible || line.state === "cancelled" || line.state === "paused" ? GREY : undefined;
      const text = (value: string, wrap = false) => ({ value, textColor, wrap });
      const money = (value: number | null) => (value === null ? null : value === 0 ? { value: "Үнэгүй", textColor } : { value, type: Number, format: "#,##0", textColor });
      return [
        text(line.day), text(line.weekday), text(line.returnDay), text(line.title, true), ...(withKind ? [text(line.kindLabel)] : []),
        text(line.duration), { value: STATE_LABELS[line.state], backgroundColor: STATE_COLORS[line.state], textColor },
        line.seatsLeft === null ? null : { value: line.seatsLeft, type: Number, textColor },
        line.seatsTotal === null ? null : { value: line.seatsTotal, type: Number, textColor },
        money(line.adult), money(line.child), money(line.infant), money(line.sale), text(line.options, true), text(line.hotel, true),
        text(line.visible ? "Харагдана" : "Нуусан"), text(line.missing, true),
        { value: `${siteUrl}${line.path}`, textColor: "#1155cc" },
      ];
    }),
  ];
  return { data, sheet: name, columns: columns.map(([, width]) => ({ width })), stickyRowsCount: 1, orientation: "landscape" as const };
}

/** The «Бүх аялал» file: direct flights, land + flight, the rest, and what is missing. */
export async function departuresExportFile(trips: ExportTrip[], siteUrl: string, now: number) {
  const report = departuresExport(trips, now);
  const missing = {
    sheet: "Дутуу мэдээлэл",
    stickyRowsCount: 1,
    columns: [52, 22, 11, 80, 56].map((width) => ({ width })),
    data: [
      heading(["Аялал", "Төрөл", "Сайт дээр", "Юу дутуу", "Холбоос"]),
      ...report.missing.map((line): Row => [
        { value: line.title, wrap: true }, { value: line.kindLabel }, { value: line.visible ? "Харагдана" : "Нуусан" },
        { value: line.missing, wrap: true }, { value: `${siteUrl}${line.path}`, textColor: "#1155cc" },
      ]),
    ] as Row[],
  };
  const buffer = await writeExcelFile([
    lineSheet("Шууд нислэг", report.direct, siteUrl),
    lineSheet("Газар нислэг хосолсон", report.land, siteUrl),
    lineSheet("Бусад аялал", report.other, siteUrl, true),
    missing,
  ]).toBuffer();
  return { buffer, filename: `${BRAND.key}-buh-ayalal-${report.today}.xlsx`, report };
}
