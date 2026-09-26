export type ChunkDraft = { index: number; content: string };

export function chunkText(input: string, size = 900, overlap = 120): ChunkDraft[] {
  const text = input.replace(/\u0000/g, "").replace(/\r\n/g, "\n").trim();
  if (!text) return [];
  const cleanSize = Math.min(4000, Math.max(200, Math.floor(size)));
  const cleanOverlap = Math.min(Math.floor(cleanSize / 2), Math.max(0, Math.floor(overlap)));
  const paragraphs = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const parts: string[] = [];

  const pushHard = (block: string) => {
    const step = Math.max(1, cleanSize - cleanOverlap);
    for (let i = 0; i < block.length; i += step) {
      const slice = block.slice(i, i + cleanSize).trim();
      if (slice) parts.push(slice);
    }
  };

  let buf = "";
  for (const paragraph of paragraphs) {
    if (paragraph.length > cleanSize) {
      if (buf) {
        parts.push(buf);
        buf = "";
      }
      pushHard(paragraph);
      continue;
    }
    const next = buf ? `${buf}\n\n${paragraph}` : paragraph;
    if (next.length <= cleanSize) buf = next;
    else {
      if (buf) parts.push(buf);
      buf = paragraph;
    }
  }
  if (buf) parts.push(buf);

  return parts.map((content, index) => ({ index, content }));
}
