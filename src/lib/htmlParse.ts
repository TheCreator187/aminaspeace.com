/** HTML parsing that works in Web Workers (no DOMParser). */

export type ParsedPage = {
  text: string;
  mailtoLinks: string[];
};

function stripHtmlToText(html: string): string {
  let s = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  s = s.replace(/<[^>]+>/g, " ");
  s = s
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'");
  return s.replace(/\s+/g, " ").trim();
}

function mailtoFromHtml(html: string): string[] {
  const out: string[] = [];
  const re = /href\s*=\s*["']mailto:([^"'?]+)/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const em = decodeURIComponent(m[1].trim());
    if (em) out.push(em);
  }
  return out;
}

export function parseHtmlDocument(html: string): ParsedPage {
  if (typeof DOMParser !== "undefined") {
    try {
      const doc = new DOMParser().parseFromString(html, "text/html");
      const mailtoLinks: string[] = [];
      for (const a of doc.querySelectorAll('a[href^="mailto:"]')) {
        const em = (a.getAttribute("href") || "")
          .replace(/^mailto:/i, "")
          .split("?")[0]
          .trim();
        if (em) mailtoLinks.push(em);
      }
      const text = doc.body?.innerText?.trim() || stripHtmlToText(html);
      return { text, mailtoLinks };
    } catch {
      /* fall through */
    }
  }
  return { text: stripHtmlToText(html), mailtoLinks: mailtoFromHtml(html) };
}
