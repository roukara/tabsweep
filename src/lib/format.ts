// コピーする文字列への変換（spec F6, §11）

export type CopyFormat = "markdown" | "url";

export type FormatRow = { index: number; title: string; url: string };

function cleanTitle(title: string | undefined): string {
  return String(title ?? "").replace(/[\r\n]+/g, " ").trim();
}

function escapeMarkdown(text: string): string {
  return text.replace(/([\[\]])/g, "\\$1");
}

export function formatTabs(rows: FormatRow[], format: CopyFormat): string {
  const seen = new Set<string>();
  const lines: string[] = [];
  for (const row of [...rows].sort((a, b) => a.index - b.index)) {
    if (seen.has(row.url)) continue;
    seen.add(row.url);
    if (format === "url") {
      lines.push(row.url);
    } else {
      const title = cleanTitle(row.title) || row.url;
      lines.push(`- [${escapeMarkdown(title)}](${row.url})`);
    }
  }
  return lines.join("\n");
}
