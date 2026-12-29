import { readFileSync } from "node:fs";
import path from "node:path";

import { Circle, Document, Ellipse, Font, Image, Page, Path, Rect, renderToBuffer, StyleSheet, Svg, Text, View } from "@react-pdf/renderer";

import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteUrl";
import { BAGS, CHINA_LIMITS, DO, DO_NOT, PACKING, PASSPORT, POWER_BANK, POWER_BANK_CHINA, type TripTraits } from "@/lib/travelEssentials";
import type { InstructionSection } from "@/lib/tripInstructions";

/**
 * «Аяллын заавар» as an A4 file customers keep and forward: a drawn first page with boxes to tick, then the text.
 * Both come from what the trip page shows, so an edit in the admin changes both. Noto Sans is embedded: the PDF's built-in fonts have no Ө, Ү or ₮.
 */
// The files are listed in next.config.mjs (outputFileTracingIncludes); without the ignore the build packs the whole project.
const asset = (...parts: string[]) => path.join(/*turbopackIgnore: true*/ process.cwd(), ...parts);

Font.register({
  family: "Noto",
  fonts: [
    { src: asset("src", "assets", "fonts", "NotoSans-Regular.ttf") },
    { src: asset("src", "assets", "fonts", "NotoSans-Bold.ttf"), fontWeight: 700 },
  ],
});
// Mongolian words are never broken by English hyphenation rules.
Font.registerHyphenationCallback((word) => [word]);

// The bytes, not a path: a Windows path reads as an address ("c:") and the logo was left out.
const logo = () => ({ data: readFileSync(asset("public", ...BRAND.logo.split("/").filter(Boolean))), format: BRAND.logo.endsWith(".png") ? "png" as const : "jpg" as const });

const styles = StyleSheet.create({
  page: { fontFamily: "Noto", color: "#14212e", paddingTop: 30, paddingBottom: 52, paddingHorizontal: 40 },
  head: { flexDirection: "row", alignItems: "center", paddingBottom: 10, borderBottomWidth: 2, borderBottomColor: BRAND.goldHex },
  logo: { width: 46, height: 46, objectFit: "contain", marginRight: 14 },
  title: { fontSize: 18, fontWeight: 700, color: BRAND.navyHex },
  trip: { fontSize: 10.5, marginTop: 2 },
  heading: { fontWeight: 700, color: BRAND.navyHex, marginBottom: 3 },
  row: { flexDirection: "row", marginBottom: 2.5 },
  dot: { width: 13, fontWeight: 700, color: BRAND.navyHex },
  line: { flex: 1 },
  panel: { flexDirection: "row", alignItems: "center", backgroundColor: BRAND.navyHex, color: "#ffffff", borderRadius: 8, padding: 16, marginTop: 14 },
  art: { position: "relative", width: 72, height: 90 },
  tag: { position: "absolute", left: 0, right: 0, textAlign: "center", fontSize: 11, fontWeight: 700, color: "#0d2236" },
  part: { fontSize: 13.5, fontWeight: 700, color: BRAND.navyHex, marginTop: 18, marginBottom: 8 },
  box: { width: 12, height: 12, borderWidth: 1.3, borderColor: BRAND.navyHex, borderRadius: 2.5, marginRight: 8 },
  foot: { position: "absolute", left: 40, right: 40, top: 800, paddingTop: 6, borderTopWidth: 1, borderTopColor: "#c9d1d9", flexDirection: "row", justifyContent: "space-between", fontSize: 9.5 },
});

/** The reading size first; the smaller ones only when they bring a short text onto a single page after the drawn one. */
const SIZES = [11, 10.5, 10, 9.6];
const SHORT_GUIDE = 3500;

function Line({ text }: { text: string }) {
  // The text's own number or star is its mark; anything else gets a dot.
  const own = /^(\d+[.)]|[*•-])\s*(.+)$/.exec(text);
  const number = own && /\d/.test(own[1]) ? own[1] : null;
  return (
    <View style={styles.row} wrap={text.length > 400}>
      <Text style={number ? [styles.dot, { width: 24 }] : styles.dot}>{number ?? "•"}</Text>
      <Text style={styles.line}>{own ? own[2] : text}</Text>
    </View>
  );
}

type Guide = { title: string; sections: InstructionSection[]; phone: string; traits: TripTraits };

const outline = { fill: "none", stroke: BRAND.navyHex, strokeWidth: 3 } as const;

function BagArt({ kind, weight }: { kind: "checked" | "cabin"; weight: string }) {
  return (
    <View style={styles.art}>
      <Svg viewBox="0 0 120 150" style={{ width: 72, height: 90 }}>
        {kind === "checked" ? (
          <>
            <Path {...outline} d="M44 34V12a5 5 0 0 1 5-5h22a5 5 0 0 1 5 5v22" />
            <Rect {...outline} x="16" y="34" width="88" height="100" rx="13" />
            <Path {...outline} strokeWidth={6} d="M32 134v8M88 134v8" />
          </>
        ) : (
          <>
            <Path {...outline} d="M46 46V36a14 14 0 0 1 28 0v10" />
            <Path {...outline} d="M26 74a28 28 0 0 1 28-28h12a28 28 0 0 1 28 28v54a11 11 0 0 1-11 11H37a11 11 0 0 1-11-11Z" />
            <Path {...outline} d="M26 88h-5a7 7 0 0 0-7 7v26a7 7 0 0 0 7 7h5M94 88h5a7 7 0 0 1 7 7v26a7 7 0 0 1-7 7h-5" />
          </>
        )}
        <Rect x="30" y="70" width="60" height="36" rx="7" fill={BRAND.goldHex} />
      </Svg>
      <Text style={[styles.tag, { top: 45 }]}>{weight}</Text>
    </View>
  );
}

function PassportArt() {
  return (
    <View style={[styles.art, { marginLeft: 18 }]}>
      <Svg viewBox="0 0 120 150" style={{ width: 72, height: 90 }}>
        <Rect x="14" y="4" width="92" height="140" rx="9" fill={BRAND.goldHex} />
        <Circle cx="60" cy="50" r="20" fill="none" stroke="#0d2236" strokeWidth={2.4} />
        <Ellipse cx="60" cy="50" rx="8" ry="20" fill="none" stroke="#0d2236" strokeWidth={2.4} />
        <Path d="M40 50h40" stroke="#0d2236" strokeWidth={2.4} />
      </Svg>
      <Text style={[styles.tag, { top: 50 }]}>6+ сар</Text>
      <Text style={[styles.tag, { top: 65, fontSize: 7.5 }]}>хүчинтэй</Text>
    </View>
  );
}

/** A tick or a cross: Noto Sans has neither sign. */
function Mark({ good }: { good: boolean }) {
  return (
    <Svg viewBox="0 0 24 24" style={{ width: 12, height: 12, marginRight: 7, marginTop: 1.5 }}>
      <Path d={good ? "M4 12l5 6L20 6" : "M5 5l14 14M19 5L5 19"} fill="none" stroke={good ? "#1d7148" : "#b3261e"} strokeWidth={3.4} />
    </Svg>
  );
}

function Essentials({ flies, china }: TripTraits) {
  return (
    <View style={{ fontSize: 10.5, lineHeight: 1.4 }}>
      <View style={styles.panel}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14.5, fontWeight: 700 }}>{PASSPORT.title}</Text>
          <Text style={{ marginTop: 4 }}>{PASSPORT.text}</Text>
          <Text style={{ marginTop: 9, fontWeight: 700, color: BRAND.goldHex }}>{PASSPORT.childTitle}</Text>
          {PASSPORT.child.map((line) => <Text key={line} style={{ marginTop: 2 }}>{line}</Text>)}
        </View>
        <PassportArt />
      </View>

      {flies && (
        <View>
          <Text style={styles.part}>Юуг хаана нь хийх вэ?</Text>
          <View style={{ flexDirection: "row" }}>
            {BAGS.map((bag) => (
              <View key={bag.key} style={{ flex: 1, flexDirection: "row" }}>
                <BagArt kind={bag.key} weight={bag.weight} />
                <View style={{ flex: 1, paddingLeft: 10, paddingRight: 12, paddingTop: 6 }}>
                  <Text style={{ fontWeight: 700, marginBottom: 3 }}>{bag.name}</Text>
                  {bag.items.map((item) => <Text key={item} style={{ marginBottom: 3 }}>{item}</Text>)}
                </View>
              </View>
            ))}
          </View>
          <Text style={{ marginTop: 7 }}>{china ? `${POWER_BANK} ${POWER_BANK_CHINA}` : POWER_BANK}</Text>
        </View>
      )}

      <Text style={styles.part}>Чемоданаа баглая</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
        {PACKING.map((item) => (
          <View key={item.key} style={{ width: "50%", flexDirection: "row", alignItems: "center", marginBottom: 7 }}>
            <View style={styles.box} />
            <Text>{item.label}</Text>
          </View>
        ))}
      </View>

      <Text style={[styles.part, { marginTop: 11 }]}>Хил дээр, замдаа</Text>
      <View style={{ flexDirection: "row" }}>
        {[DO, DO_NOT].map((lines, index) => (
          <View key={index} style={{ flex: 1, paddingRight: 14 }}>
            {lines.map((line) => (
              <View key={line} style={{ flexDirection: "row", marginBottom: 5 }}>
                <Mark good={index === 0} />
                <Text style={styles.line}>{line}</Text>
              </View>
            ))}
          </View>
        ))}
      </View>
      {china && (
        <Text style={{ marginTop: 6 }}>
          <Text style={{ fontWeight: 700 }}>Хятад руу нэг хүн авч орох дээд хэмжээ: </Text>
          {`${CHINA_LIMITS.map((limit) => `${limit.label} ${limit.amount}`).join(", ")}.`}
        </Text>
      )}
    </View>
  );
}

function draw({ title, sections, phone, traits }: Guide, size: number): Promise<Buffer> {
  return renderToBuffer(
    <Document title={`Аяллын заавар: ${title}`} author={BRAND.name} language="mn">
      <Page size="A4" style={styles.page}>
        <View style={styles.head}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- a PDF image has no alt attribute */}
          <Image style={styles.logo} src={logo()} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Аяллын заавар</Text>
            <Text style={styles.trip}>{title}</Text>
          </View>
        </View>
        <Essentials {...traits} />
        <View break style={{ fontSize: size, lineHeight: 1.4 }}>
          <Text style={[styles.title, { fontSize: 15 }]}>Дэлгэрэнгүй</Text>
          {sections.map((section, index) => (
            <View key={index} style={{ marginTop: size }}>
              {/* The heading and its first line move together: a heading never ends a page alone. */}
              {section.title && (
                <View wrap={false}>
                  <Text style={[styles.heading, { fontSize: size + 1.5 }]}>{section.title}</Text>
                  {section.lines.slice(0, 1).map((line) => <Line key={line} text={line} />)}
                </View>
              )}
              {section.lines.slice(section.title ? 1 : 0).map((line, position) => <Line key={position} text={line} />)}
            </View>
          ))}
        </View>
        <View style={styles.foot} fixed>
          <Text>{`${BRAND.name} · Утас: ${phone}`}</Text>
          <Text>{SITE_URL.replace(/^https?:\/\//, "")}</Text>
        </View>
      </Page>
    </Document>,
  );
}

const pageCount = (pdf: Buffer) => pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length ?? 1;

export async function guidePdf(guide: Guide): Promise<Buffer> {
  const first = await draw(guide, SIZES[0]);
  const length = guide.sections.reduce((sum, section) => sum + section.lines.join("").length, 0);
  if (pageCount(first) <= 2 || length > SHORT_GUIDE) return first;
  for (const size of SIZES.slice(1)) {
    const smaller = await draw(guide, size);
    if (pageCount(smaller) <= 2) return smaller;
  }
  return first;
}
