/**
 * Text rules for the trip's downloaded PDF (components/trip/TripPrintSheet.tsx),
 * which must stay short: it says each thing once.
 */

/** Staff-side remarks a file intake left inside a customer field: "(… файлд бичигдээгүй)". */
export function withoutFileRemarks(text: string): string {
  return text.replace(/\s*\([^()]*файл[^()]*\)/giu, "").trim();
}

/** Line breaks become spaces, so a day's text fills the page width. */
export function oneParagraph(text: string | null | undefined): string {
  return (text ?? "").replace(/\s*\r?\n\s*/g, " ").trim();
}

const PASSENGER_LINE = /^(?:том\s*хүн|хүүхэд|нярай)/iu;
/** "Ганцаараа явах … - 1,500,000₮": long only because it lists the hotels. */
const SINGLE_ROOM_LINE = /^ганц/iu;
const AMOUNT = /\d{1,3}(?:[,. ']\d{3})+|\d{5,}/g;

function amountsIn(text: string): number[] {
  return (text.match(AMOUNT) ?? []).map((value) => Number(value.replace(/\D/g, "")));
}

/**
 * The intro under the title: the description, else the summary, without pasted
 * web addresses (a partner's page), and never a price list the table repeats.
 */
export function introText(...candidates: Array<string | null | undefined>): string {
  for (const candidate of candidates) {
    const text = oneParagraph((candidate ?? "").replace(/(?:https?:\/\/|www\.)\S+/giu, ""));
    if (text && amountsIn(text).length < 3) return text;
  }
  return "";
}

/**
 * The price remarks worth printing under the price table: not the per-date
 * restatements ("2027-01-01, … - Том хүн …") and not a passenger line whose
 * every amount the table already shows.
 */
export function remarksBeyondTable(lines: readonly string[], shown: ReadonlySet<number>): string[] {
  const seen = new Set<string>();
  return lines.flatMap((raw) => {
    const line = raw.trim();
    const key = line.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    if (!line || seen.has(key) || /\d{4}-\d{2}-\d{2}/.test(line)) return [];
    seen.add(key);
    const amounts = amountsIn(line);
    const restates = (PASSENGER_LINE.test(line) && line.length <= 60) || SINGLE_ROOM_LINE.test(line);
    const repeated = restates && amounts.length > 0 && amounts.every((value) => shown.has(value));
    return repeated ? [] : [line];
  });
}
