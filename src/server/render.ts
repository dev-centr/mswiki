export interface TocItem {
  id: string;
  text: string;
  level: number;
}

export interface RenderResult {
  html: string;
  toc: TocItem[];
  plainText: string;
  internalLinks: string[];
  peerLinks: Array<{ prefix: string; slug: string }>;
}

export function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function headingId(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "section";
}

/**
 * Lightweight, safe Markdown + Wikitext-compatible renderer for MSWiki articles.
 * Never allows raw script/style HTML injection; supports:
 *   - ## / ### headings and == / === headings
 *   - ```lang ... ``` fenced code blocks
 *   - GFM pipe tables (wrapped in sticky-header .wiki-table-wrap)
 *   - [[Internal_Slug|Label]] and [[peer:Remote_Slug|Label]] cross-links
 *   - > / > [!WARNING] callouts
 *   - **bold**, *italic*, `inline code`, [label](https://...)
 */
export function renderWikiMarkup(
  raw: string,
  opts?: {
    knownSlugs?: Set<string>;
    peerMap?: Map<string, string>;
    resolveRemote?: (prefix: string, target: string) => { remoteUrl: string; remoteTitle?: string; drifted?: boolean } | null;
  }
): RenderResult {
  const lines = raw.replace(/\r\n/g, "\n").split("\n");
  const toc: TocItem[] = [];
  const internalLinks = new Set<string>();
  const peerLinks: Array<{ prefix: string; slug: string }> = [];
  const out: string[] = [];

  const renderInline = (text: string): string => {
    const codeSpans: string[] = [];
    let safe = text.replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeSpans.push(`<code>${escapeHtml(code)}</code>`) - 1;
      return `\u0000CODE${idx}\u0000`;
    });

    safe = escapeHtml(safe);

    // Wiki links: [[Target|Label]], [[peer:Slug|Label]], or rename-safe [[peer@uuid|Label]]
    safe = safe.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, rawTarget: string, rawLabel?: string) => {
      const target = rawTarget.trim();
      const label = (rawLabel || target.replace(/_/g, " ")).trim();
      const atMatch = target.match(/^([a-zA-Z0-9_-]+)@([0-9a-fA-F-]{8,})$/);
      if (atMatch) {
        const prefix = atMatch[1].toLowerCase();
        const uuid = atMatch[2];
        peerLinks.push({ prefix, slug: uuid });
        const resolved = opts?.resolveRemote?.(prefix, uuid);
        if (resolved?.remoteUrl) {
          const textLabel = rawLabel ? rawLabel.trim() : resolved.remoteTitle || uuid;
          return `<a class="${resolved.drifted ? "wikilink-red" : "wikilink-peer"}" href="${escapeHtml(resolved.remoteUrl)}" target="_blank" rel="noopener noreferrer" title="UUID-resolved interwiki link (${escapeHtml(prefix)}@${escapeHtml(uuid)})">${escapeHtml(textLabel)} ↗</a>`;
        }
        return `<a class="wikilink-red" href="/federation" title="Unsubscribed UUID prefix ${escapeHtml(prefix)}">${escapeHtml(label)}</a>`;
      }
      const colonIdx = target.indexOf(":");
      if (colonIdx > 0 && !target.startsWith("http")) {
        const prefix = target.slice(0, colonIdx).toLowerCase();
        const remoteSlug = target.slice(colonIdx + 1).replace(/\s+/g, "_");
        peerLinks.push({ prefix, slug: remoteSlug });
        const resolved = opts?.resolveRemote?.(prefix, remoteSlug);
        if (resolved?.remoteUrl) {
          return `<a class="${resolved.drifted ? "wikilink-red" : "wikilink-peer"}" href="${escapeHtml(resolved.remoteUrl)}" target="_blank" rel="noopener noreferrer" title="Subscribed interwiki link ${escapeHtml(prefix)}">${escapeHtml(label)} ↗</a>`;
        }
        const peerBase = opts?.peerMap?.get(prefix);
        if (peerBase) {
          return `<a class="wikilink-peer" href="${escapeHtml(peerBase.replace(/\/$/, ""))}/wiki/${encodeURIComponent(remoteSlug)}" target="_blank" rel="noopener noreferrer" title="Interwiki link ${escapeHtml(prefix)}">${escapeHtml(label)} ↗</a>`;
        }
        return `<a class="wikilink-red" href="/federation" title="Unsubscribed prefix ${escapeHtml(prefix)}">${escapeHtml(prefix)}:${escapeHtml(label)}</a>`;
      }
      const slug = target.replace(/\s+/g, "_");
      internalLinks.add(slug);
      const exists = !opts?.knownSlugs || opts.knownSlugs.has(slug);
      return `<a class="${exists ? "" : "wikilink-red"}" href="/wiki/${encodeURIComponent(slug)}">${escapeHtml(label)}</a>`;
    });

    // External markdown links [text](https://...)
    safe = safe.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|\/[^\s)]+)\)/g, (_, label: string, url: string) => {
      const external = url.startsWith("http");
      return `<a href="${escapeHtml(url)}"${external ? ' target="_blank" rel="noopener noreferrer"' : ""}>${label}</a>`;
    });

    safe = safe.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    safe = safe.replace(/\*([^*]+)\*/g, "<em>$1</em>");
    safe = safe.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeSpans[Number(idx)] ?? "");
    return safe;
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    const fence = line.match(/^```(\w*)\s*$/);
    if (fence) {
      const lang = fence[1] || "text";
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].match(/^```\s*$/)) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      out.push(`<pre data-lang="${escapeHtml(lang)}"><code>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Markdown or Wikitext headings
    const mdHeading = line.match(/^(#{2,4})\s+(.+)$/);
    const wikiHeading = line.match(/^(={2,4})\s*(.+?)\s*\1\s*$/);
    if (mdHeading || wikiHeading) {
      const level = mdHeading ? mdHeading[1].length : wikiHeading![1].length;
      const text = (mdHeading ? mdHeading[2] : wikiHeading![2]).trim();
      const id = headingId(text);
      toc.push({ id, text, level });
      out.push(`<h${level} id="${escapeHtml(id)}">${renderInline(text)}</h${level}>`);
      i++;
      continue;
    }

    // Callout / blockquote
    if (line.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].startsWith(">")) {
        quoteLines.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      const first = quoteLines[0] || "";
      const isWarn = /^\[!(WARNING|CAUTION|IMPORTANT)\]/i.test(first);
      const body = quoteLines
        .filter((l, idx) => !(idx === 0 && /^\[![A-Z]+\]/i.test(l)))
        .map((l) => renderInline(l))
        .join("<br />");
      out.push(`<div class="wiki-callout${isWarn ? " wiki-callout-warn" : ""}">${body}</div>`);
      continue;
    }

    // GFM Table
    if (line.includes("|") && i + 1 < lines.length && /^\s*\|?[\s:\-|]+\|[\s:\-|]*$/.test(lines[i + 1])) {
      const splitRow = (r: string) =>
        r
          .trim()
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());
      const headers = splitRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        rows.push(splitRow(lines[i]));
        i++;
      }
      const thead = `<thead><tr>${headers.map((h) => `<th>${renderInline(h)}</th>`).join("")}</tr></thead>`;
      const tbody = `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${renderInline(c)}</td>`).join("")}</tr>`).join("")}</tbody>`;
      out.push(`<div class="wiki-table-wrap"><table>${thead}${tbody}</table></div>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*[-*]\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ul>${items.join("")}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`);
        i++;
      }
      out.push(`<ol>${items.join("")}</ol>`);
      continue;
    }

    // Standalone Markdown block image: ![alt](/path-or-https-url)
    const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(((?:\/|https:\/\/)[^\s)]+)\)$/);
    if (imgMatch) {
      const alt = imgMatch[1].trim();
      const src = imgMatch[2].trim();
      out.push(
        `<figure class="wiki-figure"><img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" />${
          alt ? `<figcaption>${escapeHtml(alt)}</figcaption>` : ""
        }</figure>`
      );
      i++;
      continue;
    }

    // Paragraph
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].startsWith("```") &&
      !lines[i].startsWith(">") &&
      !/^#{2,4}\s+/.test(lines[i]) &&
      !/^={2,4}\s/.test(lines[i]) &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^!\[[^\]]*\]\((?:\/|https:\/\/)[^\s)]+\)$/.test(lines[i].trim())
    ) {
      para.push(lines[i]);
      i++;
    }
    out.push(`<p>${renderInline(para.join(" "))}</p>`);
  }

  const html = out.join("\n");
  const plainText = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return { html, toc, plainText, internalLinks: Array.from(internalLinks), peerLinks };
}
