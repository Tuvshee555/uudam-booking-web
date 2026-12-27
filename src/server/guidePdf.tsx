import { readFileSync } from "node:fs";
import path from "node:path";

import { Document, Font, Image, Page, renderToBuffer, StyleSheet, Text, View } from "@react-pdf/renderer";

import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteUrl";
import type { InstructionSection } from "@/lib/tripInstructions";

/**
 * «Аяллын заавар» as an A4 file customers keep and forward. Drawn from the same text the trip page shows, so an edit
 * in the admin changes both. Noto Sans is embedded: the PDF's built-in fonts have no Ө, Ү or ₮.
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
  foot: { position: "absolute", left: 40, right: 40, top: 800, paddingTop: 6, borderTopWidth: 1, borderTopColor: "#c9d1d9", flexDirection: "row", justifyContent: "space-between", fontSize: 9.5 },
});

/** The reading size first; the smaller ones only when they bring a short guide onto a single page. */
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

type Guide = { title: string; sections: InstructionSection[]; phone: string };

function draw({ title, sections, phone }: Guide, size: number): Promise<Buffer> {
  return renderToBuffer(
    <Document title={`Аяллын заавар, зөвлөгөө: ${title}`} author={BRAND.name} language="mn">
      <Page size="A4" style={styles.page}>
        <View style={styles.head}>
          {/* eslint-disable-next-line jsx-a11y/alt-text -- a PDF image has no alt attribute */}
          <Image style={styles.logo} src={logo()} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Аяллын заавар, зөвлөгөө</Text>
            <Text style={styles.trip}>{title}</Text>
          </View>
        </View>
        <View style={{ fontSize: size, lineHeight: 1.4 }}>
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
  if (pageCount(first) === 1 || length > SHORT_GUIDE) return first;
  for (const size of SIZES.slice(1)) {
    const smaller = await draw(guide, size);
    if (pageCount(smaller) === 1) return smaller;
  }
  return first;
}
