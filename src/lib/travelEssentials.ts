import { tripDestinations } from "./destinations";

/**
 * The short, drawn part of «Аяллын заавар»: what a traveller has to do, in as few words as it takes. Every line is
 * the short form of one in the full rules (the trip's own text and lib/travelGuide.ts), which stay below it in full.
 * The trip page and the PDF both draw this.
 */
export const PASSPORT = {
  title: "Паспортоо одоо нээгээд хугацааг нь хараарай",
  text: "Дуусах хугацаа нь 6 сараас дээш үлдсэн байх ёстой. Урагдсан, гэмтсэн бол шинэчлүүлнэ.",
  childTitle: "18 нас хүрээгүй хүүхэдтэй бол",
  child: ["Төрсний гэрчилгээг нь хамт авна.", "Эцэг, эхээс нь өөр хүнтэй явбал нотариатаар баталсан итгэмжлэл хэрэгтэй."],
};

export type Bag = { key: "checked" | "cabin"; name: string; weight: string; items: string[] };

export const BAGS: Bag[] = [
  { key: "checked", name: "Том чемодан", weight: "20 кг", items: ["Хувцас, гутал", "100 мл-ээс том шампунь, тос, гель"] },
  { key: "cabin", name: "Гар тээш", weight: "5 кг", items: ["Паспорт, мөнгө, үнэт зүйл", "Power bank, компьютер, камер", "100 мл хүртэлх шингэн, тунгалаг уутанд"] },
];

export const POWER_BANK = "Power bank 20,000 mAh-аас ихгүй байна.";
export const POWER_BANK_CHINA = "Хятадын дотоод нислэгт CCC тэмдэггүй power bank оруулахгүй.";

export type PackingItem = { key: string; label: string };

export const PACKING: PackingItem[] = [
  { key: "passport", label: "Паспорт" },
  { key: "papers", label: "Даатгал, тийз, виз" },
  { key: "money", label: "Банкны карт, валют" },
  { key: "medicine", label: "Тогтмол уудаг эм" },
  { key: "charger", label: "Цэнэглэгч, залгуурын адаптер" },
  { key: "power", label: "Power bank" },
  { key: "clothes", label: "Цаг агаарт нь тохирсон хувцас" },
  { key: "shoes", label: "Алхахад эвтэйхэн гутал" },
  { key: "sun", label: "Нарны тос, шил, малгай" },
  { key: "umbrella", label: "Жижиг шүхэр" },
  { key: "wash", label: "Угаалгын хэрэгсэл" },
  { key: "daypack", label: "Өдрийн жижиг үүргэвч" },
];

export const DO = [
  "Хөтөч, ажилтны хэлсэн цагт ирнэ. Хоцорсны зардлыг өөрөө төлнө.",
  "Буудлын карт, хөтөчийн утасны зургийг утсандаа авна.",
  "15 сая төгрөгөөс дээш бэлэн мөнгөө гаальд мэдүүлнэ.",
];

export const DO_NOT = [
  "Бусдын ачаа, дайвар зүйл авахгүй.",
  "Согтуугаар хил гарахгүй.",
  "Хөтөчид хэлэлгүй группээсээ салахгүй.",
];

/** What China lets one traveller bring in; the full rules carry the same figures. */
export const CHINA_LIMITS = [
  { amount: "2 л", label: "архи, дарс тус бүр" },
  { amount: "3 л", label: "пиво" },
  { amount: "200 ш", label: "янжуур" },
];

export type TripTraits = { flies: boolean; china: boolean };

type Trip = {
  title: string;
  summary?: string | null;
  country?: string | null;
  city?: string | null;
  destinations?: string[] | null;
  itinerary?: unknown;
  sourceMetadata?: unknown;
};

/** Baggage is an airline's matter and the customs limits are China's: each shows only on the trips it is about. */
export function tripTraits(trip: Trip): TripTraits {
  const type = (trip.sourceMetadata as Record<string, unknown> | null | undefined)?.transport_type;
  const flies = typeof type === "string" && type
    ? type !== "land"
    : /нисл|нисэх|онгоц/i.test(JSON.stringify([trip.title, trip.summary, trip.itinerary]));
  return { flies, china: tripDestinations(trip).some((destination) => destination.country === "Хятад") };
}
