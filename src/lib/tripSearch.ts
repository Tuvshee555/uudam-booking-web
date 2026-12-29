import { fold, tripDestinations } from "./destinations";

/**
 * Finds what a visitor meant, not only what they spelled. People type Mongolian names in Latin letters the way they
 * sound, and with slips of the thumb, so words are compared by sound first and by nearest spelling last:
 *
 *   0  the word as written, or the same sound, at the start of a word
 *   1  a short piece from the middle of a word, or a name with a Mongolian ending on it
 *   2+ a spelling mistake, one more for every letter that differs
 *
 * Only the best group is shown: a clean match never brings the near misses with it.
 */

const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "io", ж: "j", з: "z", и: "i", й: "i", к: "k", л: "l", м: "m",
  н: "n", о: "o", ө: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ү: "u", ф: "f", х: "h", ц: "ts", ч: "ch", ш: "sh",
  щ: "sh", ъ: "", ы: "i", ь: "", э: "e", ю: "iu", я: "ia",
};

/** One spelling for everything that sounds alike, in either alphabet. Rules of sound only: no place is named here. */
export function soundOf(word: string): string {
  return Array.from(word.toLowerCase()).map((letter) => CYRILLIC[letter] ?? letter).join("")
    .replace(/[^a-z0-9]/g, "")
    .replace(/x(?=i)/g, "s")
    .replace(/x|kh/g, "h")
    .replace(/ph/g, "p")
    .replace(/th/g, "t")
    .replace(/sh/g, "s")
    .replace(/zh|ch|ts|dz|q/g, "j")
    .replace(/ck|c/g, "k")
    .replace(/w/g, "v")
    .replace(/ng/g, "n")
    .replace(/y/g, "i")
    .replace(/[ou]+/g, "u")
    .replace(/(.)\1+/g, "$1")
    .replace(/ei|ie/g, "e")
    .replace(/(.)\1+/g, "$1");
}

/** Letters that differ between two words; two swapped neighbours count as one. */
function distance(a: string, b: string): number {
  let before: number[] = [];
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    before = previous;
    previous = row;
  }
  return previous[b.length];
}

/** Short words are names of their own when a letter changes, so they get no second guess. */
const mistakesAllowed = (length: number) => (length < 4 ? 0 : length < 7 ? 1 : 2);

type Index = {
  text: string;
  /** Titles and places: the names a spelling mistake is measured against. */
  names: string[];
  /** Sights, categories and tags: found by sound, too general to guess at («далайн эрэг» is not a misspelt city). */
  labels: string[];
  /** Whole place names; one of several words counts only in full ("цагаан сар" is not the Great Wall). */
  places: { single: string[]; phrases: string[] };
};

/** Each word's sound, and each pair of neighbours as one word: names are typed with and without the space. */
function soundsOf(names: string[]): string[] {
  return [...new Set(names.flatMap((name) => {
    const words = fold(name).split(" ");
    return [...words, ...words.slice(1).map((word, index) => words[index] + word)].map(soundOf);
  }))].filter(Boolean);
}

function placesOf(names: string[]): Index["places"] {
  const folded = names.map(fold).filter(Boolean);
  return {
    single: folded.filter((name) => !name.includes(" ")).map(soundOf),
    phrases: folded.filter((name) => name.includes(" ")).map((name) => soundOf(name)),
  };
}

function soundCost(sound: string, candidates: string[]): number {
  let best = Number.POSITIVE_INFINITY;
  const allowed = mistakesAllowed(sound.length);
  for (const candidate of candidates) {
    if (candidate.startsWith(sound)) return 0;
    if (candidate.length < 4) continue;
    if (sound.startsWith(candidate) && sound.length - candidate.length <= 3) best = Math.min(best, 1);
    if (!allowed) continue;
    // The whole name, or its beginning while the rest is still being typed.
    const lengths = sound.length < 5 ? [] : [sound.length - 1, sound.length, sound.length + 1].filter((length) => length < candidate.length);
    for (const spelling of [candidate, ...lengths.map((length) => candidate.slice(0, length))]) {
      if (Math.abs(spelling.length - sound.length) > allowed) continue;
      const mistakes = distance(sound, spelling);
      // A finished name is a better guess than the start of a longer one.
      if (mistakes <= allowed) best = Math.min(best, 1 + mistakes + (spelling === candidate ? 0 : 0.5));
    }
  }
  return best;
}

function wordCost(word: string, index: Index): number {
  if (` ${index.text}`.includes(` ${word}`) || (word.length >= 4 && index.text.includes(word))) return 0;
  const sound = soundOf(word);
  if (sound && index.labels.some((label) => label.startsWith(sound))) return 0;
  const cost = sound ? soundCost(sound, index.names) : Number.POSITIVE_INFINITY;
  return cost > 0 && index.text.includes(word) ? 1 : cost;
}

/** "Trip" and "to", in both alphabets: they name nothing, and every trip has them. */
const FILLER = new Set(["аялал", "аяллын", "аяллууд", "аялах", "явах", "явъя", "руу", "луу", "aylal", "yavah", "yawah", "ywah", "ywh", "trip", "tour", "travel", "to"].map(soundOf));

export type Found<T> = { items: T[]; /** Nothing is called that: these are the nearest names. */ nearest: boolean };

function closest<T>(items: T[], query: string, indexOf: (item: T) => Index): Found<T> {
  const typed = fold(query).split(" ").filter(Boolean);
  if (!typed.length) return { items, nearest: false };
  const named = typed.filter((word) => !FILLER.has(soundOf(word)));
  const words = named.length ? named : typed;

  const best = (scored: { item: T; cost: number }[], nearest?: boolean): Found<T> => {
    const cost = Math.min(...scored.map((entry) => entry.cost));
    if (!Number.isFinite(cost)) return { items: [], nearest: false };
    return { items: scored.filter((entry) => entry.cost === cost).map((entry) => entry.item), nearest: nearest ?? cost > 1 };
  };

  const all = best(items.map((item) => {
    const index = indexOf(item);
    return { item, cost: Math.max(...words.map((word) => wordCost(word, index))) };
  }));
  if (all.items.length || words.length === 1) return all;

  // No trip has every word: the place alone decides, so an extra word never empties the page. Without a place there
  // is nothing to show — other trips under a place we do not sell would be a wrong answer.
  const sounds = words.map(soundOf).filter((sound) => sound.length >= 3);
  const pairs = words.slice(1).map((word, index) => soundOf(words[index] + word));
  return best(items.map((item) => {
    const { single, phrases } = indexOf(item).places;
    const named = pairs.some((pair) => phrases.includes(pair) || single.includes(pair));
    // Beside other words a short one is no misspelt place: «цагаан» is one letter away from "japan".
    const costs = sounds.map((sound) => soundCost(sound, single)).filter((cost, position) => cost <= 1 || sounds[position].length >= 6);
    return { item, cost: named ? 0 : Math.min(...costs, Number.POSITIVE_INFINITY) };
  }), true);
}

type SearchableTrip = {
  title: string;
  summary?: string | null;
  country?: string | null;
  city?: string | null;
  destinations?: string[] | null;
  categories: { categoryName: string }[];
  tags: { name: string }[];
};

const tripIndexes = new WeakMap<SearchableTrip, Index>();

function tripIndex(trip: SearchableTrip): Index {
  const known = tripIndexes.get(trip);
  if (known) return known;
  const places = [
    trip.country, trip.city,
    ...tripDestinations(trip).flatMap((destination) => [destination.label, destination.country, ...destination.terms]),
  ].filter((name): name is string => Boolean(name));
  const labels = [...(trip.destinations ?? []), ...trip.categories.map((category) => category.categoryName), ...trip.tags.map((tag) => tag.name)];
  // The summary is running text: it is searched as written, never by sound.
  const index = {
    text: fold([trip.title, ...places, ...labels, trip.summary ?? ""].join(" ")),
    names: soundsOf([trip.title, ...places]),
    labels: soundsOf(labels),
    places: placesOf(places),
  };
  tripIndexes.set(trip, index);
  return index;
}

/** The trips a visitor means by `query`, in the order given; all of them for an empty query. */
export function searchTrips<T extends SearchableTrip>(trips: T[], query: string): Found<T> {
  return closest(trips, query, tripIndex);
}

/** The places a visitor means, each known by every name in `names`. */
export function searchPlaces<T>(places: T[], query: string, names: (place: T) => string[]): T[] {
  return closest(places, query, (place) => {
    const own = names(place);
    return { text: fold(own.join(" ")), names: soundsOf(own), labels: [], places: placesOf(own) };
  }).items;
}
