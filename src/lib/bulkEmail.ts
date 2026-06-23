import { resolveEmail } from "./leadIntel";

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function normalizeEmail(raw: string): string | null {
  const e = raw.trim().toLowerCase();
  if (!e || !EMAIL_RE.test(e)) return null;
  if (/(noreply|no-reply|donotreply|mailer-daemon)/.test(e)) return null;
  return e;
}

/** Collect every usable address on a lead (primary + crawl list). */
export function collectEmailsFromLead(lead: {
  email?: string | null;
  enrichment?: Record<string, unknown> | null;
}): string[] {
  const found: string[] = [];
  const primary = resolveEmail(lead.email, lead.enrichment);
  if (primary) {
    const n = normalizeEmail(primary);
    if (n) found.push(n);
  }
  const enr = lead.enrichment;
  if (enr && Array.isArray(enr.crawl_emails)) {
    for (const item of enr.crawl_emails) {
      if (typeof item === "string") {
        const n = normalizeEmail(item);
        if (n) found.push(n);
      }
    }
  }
  return found;
}

/** Comma-separated To field (Gmail, Outlook, Apple Mail). */
export function formatEmailsForToField(emails: string[]): string {
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const e of emails) {
    const n = normalizeEmail(e);
    if (n && !seen.has(n)) {
      seen.add(n);
      unique.push(n);
    }
  }
  return unique.join(", ");
}

export function collectEmailsFromLeads(
  leads: { email?: string | null; enrichment?: Record<string, unknown> | null }[],
): { addresses: string[]; leadsWithEmail: number; leadsWithoutEmail: number } {
  const seen = new Set<string>();
  const addresses: string[] = [];
  let leadsWithEmail = 0;
  let leadsWithoutEmail = 0;

  for (const lead of leads) {
    const fromLead = collectEmailsFromLead(lead);
    if (fromLead.length === 0) {
      leadsWithoutEmail += 1;
      continue;
    }
    leadsWithEmail += 1;
    for (const e of fromLead) {
      if (!seen.has(e)) {
        seen.add(e);
        addresses.push(e);
      }
    }
  }

  return { addresses, leadsWithEmail, leadsWithoutEmail };
}

export async function copyEmailsForBulkSend(
  leads: { email?: string | null; enrichment?: Record<string, unknown> | null }[],
): Promise<{ ok: boolean; count: number; skipped: number; text: string }> {
  const { addresses, leadsWithoutEmail } = collectEmailsFromLeads(leads);
  const text = formatEmailsForToField(addresses);
  if (!text) {
    return { ok: false, count: 0, skipped: leads.length, text: "" };
  }
  await navigator.clipboard.writeText(text);
  return { ok: true, count: addresses.length, skipped: leadsWithoutEmail, text };
}
