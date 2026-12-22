// Turns the small Markdown people type into NotesCTL compose blocks, so appends
// and new notes arrive as real Notes headings, lists, and checklists. Notes adds
// no space around paragraphs, so every blank line stays, except inside a list.

export type ComposeBlock =
  | { type: "title" | "heading" | "subheading" | "body" | "quote" | "code"; text: string }
  | { type: "bulleted" | "dashed" | "numbered"; items: string[] }
  | { type: "checklist"; items: { text: string; checked: boolean }[] }
  | { type: "divider" };

export function markdownToBlocks(markdown: string): ComposeBlock[] {
  const blocks: ComposeBlock[] = [];
  const lines = markdown.replace(/\r\n?/g, "\n").split("\n");
  const last = () => blocks[blocks.length - 1];
  let start = 0; // the line the next block starts on
  const add = (block: ComposeBlock) => {
    for (let above = start - 1; above >= 0 && !lines[above].trim(); above--) blocks.push({ type: "body", text: "" });
    blocks.push(block);
  };
  let list = { indent: 0, numbered: false }; // the outermost list now being read
  const addItem = (block: Extract<ComposeBlock, { items: unknown[] }>) => {
    const previous = last();
    const indent = lines[start].search(/\S/);
    const numbered = block.type === "numbered";
    const inList = previous && "items" in previous && (indent > list.indent || numbered === list.numbered);
    if (!inList) list = { indent, numbered };
    if (previous?.type === block.type) (previous.items as unknown[]).push(...block.items);
    else if (inList) blocks.push(block);
    else add(block);
  };
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    start = index;
    if (/^\s*```/.test(line)) {
      const code: string[] = [];
      while (++index < lines.length && !/^\s*```/.test(lines[index])) code.push(lines[index]);
      add({ type: "code", text: code.join("\n") });
      continue;
    }
    if (!line.trim()) continue;
    let match: RegExpExecArray | null;
    if ((match = /^\s*#\s+(.*)$/.exec(line))) add({ type: "heading", text: match[1].trim() });
    else if ((match = /^\s*#{2,6}\s+(.*)$/.exec(line))) add({ type: "subheading", text: match[1].trim() });
    else if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) add({ type: "divider" });
    else if ((match = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(line))) {
      addItem({ type: "checklist", items: [{ text: match[2].trim(), checked: match[1] !== " " }] });
    } else if ((match = /^\s*[-*+]\s+(.*)$/.exec(line))) addItem({ type: "bulleted", items: [match[1].trim()] });
    else if ((match = /^\s*\d+[.)]\s+(.*)$/.exec(line))) addItem({ type: "numbered", items: [match[1].trim()] });
    else if ((match = /^\s*>\s?(.*)$/.exec(line))) add({ type: "quote", text: match[1] });
    else add({ type: "body", text: line.replace(/\s+$/, "") });
  }
  return blocks;
}

// Word-level diff for the review sheet (longest common subsequence).
export type DiffPart = { kind: "same" | "added" | "removed"; text: string };

export function diffWords(before: string, after: string): DiffPart[] {
  const a = before.split(/(\s+)/).filter(Boolean);
  const b = after.split(/(\s+)/).filter(Boolean);
  // Keep the table small: very long paragraphs fall back to a whole replacement.
  if (a.length * b.length > 250000) return [{ kind: "removed", text: before }, { kind: "added", text: after }];
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const parts: DiffPart[] = [];
  const add = (kind: DiffPart["kind"], text: string) => {
    const previous = parts[parts.length - 1];
    if (previous && previous.kind === kind) previous.text += text;
    else parts.push({ kind, text });
  };
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      add("same", a[i]);
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) add("removed", a[i++]);
    else add("added", b[j++]);
  }
  while (i < a.length) add("removed", a[i++]);
  while (j < b.length) add("added", b[j++]);
  return parts;
}
