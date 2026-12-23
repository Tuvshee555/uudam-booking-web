/**
 * «Аяллын заавар»: what a traveller should know before leaving, one box of text staff write in the trip editor
 * (chatbot admin → Нөхцөл). It arrives with the trip's other synced fields. One line of it is one paragraph.
 */
export function tripInstructions(sourceMetadata: Record<string, unknown> | null | undefined): string[] {
  const text = sourceMetadata?.trip_instructions;
  if (typeof text !== "string") return [];
  return text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}
