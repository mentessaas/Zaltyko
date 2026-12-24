/**
 * The small subset of Markdown the articles use. Each string of `content` is
 * one block: «## » and «### » headings, «- » and «1. » list items, «| a | b |»
 * table rows (the first one is the header) and plain paragraphs. Consecutive
 * items and rows make one list or one table. Inside a line, only **bold** and
 * [text](href), and hrefs are limited to our own pages and HTTPS.
 */
export type BlogBlock =
  | { type: "h2" | "h3" | "p"; text: string }
  | { type: "ul" | "ol"; items: string[] }
  | { type: "table"; head: string[]; rows: string[][] };

export type InlinePart = { type: "text" | "bold"; text: string } | { type: "link"; text: string; href: string };

const ORDERED = /^\d+\. /;
const cells = (row: string) => row.replace(/^\||\|$/g, "").split("|").map((cell) => cell.trim());

export function parseBlocks(content: readonly string[]): BlogBlock[] {
  const blocks: BlogBlock[] = [];
  for (const line of content) {
    const last = blocks.at(-1);
    if (line.startsWith("## ")) blocks.push({ type: "h2", text: line.slice(3) });
    else if (line.startsWith("### ")) blocks.push({ type: "h3", text: line.slice(4) });
    else if (line.startsWith("- ")) {
      if (last?.type === "ul") last.items.push(line.slice(2));
      else blocks.push({ type: "ul", items: [line.slice(2)] });
    } else if (ORDERED.test(line)) {
      const item = line.replace(ORDERED, "");
      if (last?.type === "ol") last.items.push(item);
      else blocks.push({ type: "ol", items: [item] });
    } else if (line.startsWith("|")) {
      if (last?.type === "table") last.rows.push(cells(line));
      else blocks.push({ type: "table", head: cells(line), rows: [] });
    } else blocks.push({ type: "p", text: line });
  }
  return blocks;
}

const INLINE = /\*\*([^*]+)\*\*|\[([^\]]+)\]\((\/[^)\s]*|https:\/\/[^)\s]+)\)/g;

export function parseInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let from = 0;
  for (const match of text.matchAll(INLINE)) {
    if (match.index > from) parts.push({ type: "text", text: text.slice(from, match.index) });
    if (match[1]) parts.push({ type: "bold", text: match[1] });
    else parts.push({ type: "link", text: match[2], href: match[3] });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push({ type: "text", text: text.slice(from) });
  return parts;
}
