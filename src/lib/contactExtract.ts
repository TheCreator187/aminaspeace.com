/** Owner/contact extraction from public HTML — mirrors server contact_extractor.py */

const OWNER_LINE =
  /(?:owned|operated|founded|started|established)\s+by\s+|(?:owner|founder|president|ceo|principal|proprietor)\s*[:\-–—]\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3})/gi;
const NAME_TITLE =
  /([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})\s*[,–—\-]\s*(owner|co-owner|founder|co-founder|president|ceo|principal|managing partner|general manager|proprietor)/gi;
const TITLE_NAME =
  /(owner|co-owner|founder|co-founder|president|ceo|principal|managing partner|general manager|proprietor)\s*[:\-–—]\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,2})/gi;

export const SMALL_BUSINESS_RE =
  /\b(family[- ]owned|locally owned|local business|small business|mom[- ]and[- ]pop|independent|single location|boutique|woman[- ]owned|minority[- ]owned|veteran[- ]owned|husband and wife|locally operated)\b/gi;

export const LARGE_BUSINESS_RE =
  /\b(fortune\s*500|nasdaq|nyse|publicly traded|investor relations|corporate headquarters|nationwide locations|\d+\s+locations|franchise opportunities|franchising|global leader|multinational|enterprise[- ]scale|\d{3,}\+?\s+employees|worldwide offices)\b/gi;

export type ContactEntry = { name: string; title?: string; source: string };

function cleanName(name: string): string | null {
  const n = name.replace(/\s+/g, " ").trim();
  if (n.length < 4 || n.length > 48) return null;
  const parts = n.split(" ");
  if (parts.length > 4) return null;
  const skip = new Set(["the", "our", "your", "contact", "email", "phone", "business", "company", "team"]);
  if (parts.some((p) => skip.has(p.toLowerCase()))) return null;
  return n;
}

function addContact(contacts: ContactEntry[], seen: Set<string>, name: string | null | undefined, title?: string, source = "website") {
  if (!name) return;
  const cleaned = cleanName(name);
  if (!cleaned) return;
  const key = cleaned.toLowerCase();
  if (seen.has(key)) return;
  seen.add(key);
  contacts.push({ name: cleaned, title, source });
}

function uniqueMatches(re: RegExp, text: string, cap: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const r = new RegExp(re.source, re.flags);
  let m: RegExpExecArray | null;
  while ((m = r.exec(text)) !== null) {
    const k = m[0].toLowerCase();
    if (!seen.has(k)) { seen.add(k); out.push(m[0]); if (out.length >= cap) break; }
  }
  return out;
}

function contactsFromJsonLd(html: string): ContactEntry[] {
  const out: ContactEntry[] = [];
  const seen = new Set<string>();
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    try {
      const data = JSON.parse(m[1]);
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const rec = item as Record<string, unknown>;
        const t = rec["@type"];
        const types = (Array.isArray(t) ? t : [t]).map((x) => String(x).toLowerCase());
        if (types.includes("person")) {
          addContact(out, seen, rec.name as string, (rec.jobTitle || rec.role) as string, "json_ld");
        }
        const cp = rec.contactPoint;
        const points = Array.isArray(cp) ? cp : cp ? [cp] : [];
        for (const p of points) {
          if (p && typeof p === "object") {
            const pt = p as Record<string, unknown>;
            addContact(out, seen, pt.name as string, (pt.contactType || pt.jobTitle) as string, "json_ld");
          }
        }
        const founder = rec.founder;
        const founders = Array.isArray(founder) ? founder : founder ? [founder] : [];
        for (const f of founders) {
          if (typeof f === "string") addContact(out, seen, f, "Founder", "json_ld");
          else if (f && typeof f === "object") addContact(out, seen, (f as Record<string, unknown>).name as string, "Founder", "json_ld");
        }
      }
    } catch { /* ignore */ }
  }
  return out;
}

export function extractContactsFromPage(html: string, text: string, pagePath: string): {
  contacts: ContactEntry[];
  small_business_signals: string[];
  large_business_signals: string[];
} {
  const contacts: ContactEntry[] = [];
  const seen = new Set<string>();

  for (const c of contactsFromJsonLd(html)) addContact(contacts, seen, c.name, c.title, c.source);

  if (/about|team|contact|leadership|staff|owner/i.test(pagePath)) {
    let m: RegExpExecArray | null;
    const ol = new RegExp(OWNER_LINE.source, OWNER_LINE.flags);
    while ((m = ol.exec(text.slice(0, 12000))) !== null) addContact(contacts, seen, m[1], undefined, "about_page");
    const nt = new RegExp(NAME_TITLE.source, NAME_TITLE.flags);
    while ((m = nt.exec(text.slice(0, 12000))) !== null) addContact(contacts, seen, m[1], m[2], "about_page");
    const tn = new RegExp(TITLE_NAME.source, TITLE_NAME.flags);
    while ((m = tn.exec(text.slice(0, 12000))) !== null) addContact(contacts, seen, m[2], m[1], "about_page");
  }

  return {
    contacts: contacts.slice(0, 8),
    small_business_signals: uniqueMatches(SMALL_BUSINESS_RE, text.slice(0, 15000), 6),
    large_business_signals: uniqueMatches(LARGE_BUSINESS_RE, text.slice(0, 15000), 6),
  };
}

export function mergeContactSignals(signals: Record<string, unknown>, pageResult: ReturnType<typeof extractContactsFromPage>): void {
  const existing = (signals.contacts as ContactEntry[]) || [];
  const seen = new Set(existing.map((c) => c.name.toLowerCase()));
  for (const c of pageResult.contacts) {
    if (!seen.has(c.name.toLowerCase())) {
      seen.add(c.name.toLowerCase());
      existing.push(c);
    }
  }
  signals.contacts = existing.slice(0, 10);
  if (existing.length && !signals.contact_name) {
    signals.contact_name = existing[0].name;
    if (existing[0].title) signals.contact_title = existing[0].title;
  }
  for (const key of ["small_business_signals", "large_business_signals"] as const) {
    const merged = [...((signals[key] as string[]) || [])];
    for (const s of pageResult[key]) if (!merged.includes(s)) merged.push(s);
    signals[key] = merged.slice(0, 8);
  }
}

export function estimateCompanySize(enrichment: Record<string, unknown>): Record<string, unknown> {
  let score = 50;
  const factors: string[] = [];
  let tier = "unknown";

  const band = String(enrichment.employee_band || "").toLowerCase();
  const smallSigs = (enrichment.small_business_signals as string[]) || [];
  const largeSigs = (enrichment.large_business_signals as string[]) || [];
  const osm = (enrichment.osm as Record<string, unknown>) || {};

  if (band === "1-10" || band === "11-50") { score += 30; tier = "small"; factors.push(`employee band ${band} (ideal target)`); }
  else if (band === "51-200") { score += 10; tier = "medium"; factors.push("mid-size employee band"); }
  else if (band === "201-500" || band === "500+") { score -= 25; tier = "large"; factors.push(`large band ${band}`); }

  if (smallSigs.length) { score += Math.min(smallSigs.length * 8, 24); tier = tier === "unknown" ? "small" : tier; factors.push(`local/small language (${smallSigs.slice(0, 2).join(", ")})`); }
  if (largeSigs.length) { score -= Math.min(largeSigs.length * 10, 30); tier = "large"; factors.push(`enterprise signals (${largeSigs.slice(0, 2).join(", ")})`); }
  if (osm.brand && !smallSigs.length) { score -= 8; factors.push("franchise/brand tag on map"); }
  if (enrichment.contact_name) { score += 5; factors.push("owner/decision-maker name found"); }

  score = Math.max(0, Math.min(100, score));
  if (score >= 65) tier = tier === "unknown" ? "small" : tier;
  else if (score <= 35) tier = tier === "unknown" ? "large" : tier;

  return {
    company_size_tier: tier,
    company_size_score: score,
    company_size_factors: factors,
    is_small_business_target: tier === "small" && score >= 55,
  };
}
