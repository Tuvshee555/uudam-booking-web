/**
 * «Аяллын заавар»: what a traveller should know before leaving, one box of text staff write in the trip editor
 * (chatbot admin → Нөхцөл). It arrives with the trip's other synced fields. One line of it is one paragraph.
 */
export function tripInstructions(sourceMetadata: Record<string, unknown> | null | undefined): string[] {
  const text = sourceMetadata?.trip_instructions;
  if (typeof text !== "string") return [];
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}

/** A short line with no sentence ending and no list mark is a heading inside the text (e.g. «Аялагчийн үүрэг»). */
export function isInstructionHeading(line: string): boolean {
  return line.length <= 40 && !/[.!?:;,)]$/.test(line) && !/^(\d+[.)]|[-*•])/.test(line);
}

export type InstructionSection = { title: string | null; lines: string[] };

/** The text cut at its headings, for the PDF. Lines before the first heading come first, untitled. */
export function instructionSections(lines: string[]): InstructionSection[] {
  const sections: InstructionSection[] = [];
  for (const line of lines) {
    if (isInstructionHeading(line)) sections.push({ title: line, lines: [] });
    else if (sections.length) sections[sections.length - 1].lines.push(line);
    else sections.push({ title: null, lines: [line] });
  }
  return sections;
}
