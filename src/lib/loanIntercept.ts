/** Public-web signals for prospects shopping for loans or tied to other lenders. */

export type InterceptSignals = {
  active_application_phrases?: string[];
  competitor_lender_mentions?: string[];
  current_loan_phrases?: string[];
  switch_intent_phrases?: string[];
  lender_brands_mentioned?: string[];
  loan_intent_phrases?: string[];
  financing_keywords?: string[];
  loan_intent_paths_found?: string[];
  has_loan_form?: boolean;
  apply_link_count?: number;
  loan_intent_score?: number;
  intercept_tier?: string;
  is_loan_seeker?: boolean;
};

const PATTERNS: { key: keyof InterceptSignals; re: RegExp }[] = [
  {
    key: "active_application_phrases",
    re: /\b(apply now|start your application|loan application|get funded|pre-qualify|prequalify|application pending|check your rate)\b/gi,
  },
  {
    key: "competitor_lender_mentions",
    re: /\b(funded by|financed through|working with|loan from|approved by|powered by|existing lender)\b/gi,
  },
  {
    key: "current_loan_phrases",
    re: /\b(refinance|refinancing|loan payoff|outstanding balance|monthly payment|existing loan|paid in full|loan maturity)\b/gi,
  },
  {
    key: "switch_intent_phrases",
    re: /\b(better rates?|lower apr|compare lenders?|switch lender|beat their rate)\b/gi,
  },
  {
    key: "lender_brands_mentioned",
    re: /\b(kabbage|ondeck|bluevine|fundbox|lendio|fundera|smartbiz|paypal working capital|square capital|stripe capital)\b/gi,
  },
];

function uniqueMatches(re: RegExp, text: string, cap: number): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const r = new RegExp(re.source, re.flags);
  let m: RegExpExecArray | null;
  while ((m = r.exec(text)) !== null) {
    const k = m[0].toLowerCase();
    if (!seen.has(k)) {
      seen.add(k);
      out.push(m[0]);
      if (out.length >= cap) break;
    }
  }
  return out;
}

export function mergeInterceptIntoSignals(signals: Record<string, unknown>, text: string): void {
  for (const { key, re } of PATTERNS) {
    const found = uniqueMatches(re, text, 10);
    if (!found.length) continue;
    const existing = [...((signals[key] as string[]) || [])];
    for (const v of found) if (!existing.includes(v)) existing.push(v);
    signals[key] = existing.slice(0, 12);
  }
  const intent = [...((signals.loan_intent_phrases as string[]) || [])];
  for (const v of [
    ...((signals.active_application_phrases as string[]) || []),
    ...((signals.switch_intent_phrases as string[]) || []),
  ]) {
    if (!intent.includes(v)) intent.push(v);
  }
  signals.loan_intent_phrases = intent.slice(0, 15);
}

export function computeInterceptScore(signals: Record<string, unknown>): {
  score: number;
  applicant_signals: string[];
  tier: string;
} {
  let score = 0;
  const notes: string[] = [];
  const active = (signals.active_application_phrases as string[]) || [];
  if (active.length) {
    score += Math.min(active.length * 14, 42);
    notes.push(`Active funding search (${active.length})`);
  }
  const comp =
    ((signals.competitor_lender_mentions as string[]) || []).length +
    ((signals.lender_brands_mentioned as string[]) || []).length;
  if (comp) {
    score += Math.min(comp * 10, 30);
    const brands = (signals.lender_brands_mentioned as string[]) || [];
    notes.push(brands.length ? `Lender on site: ${brands.slice(0, 2).join(", ")}` : `Competitor context (${comp})`);
  }
  const current = (signals.current_loan_phrases as string[]) || [];
  if (current.length) {
    score += Math.min(current.length * 8, 24);
    notes.push(`Existing loan / payoff language (${current.length})`);
  }
  const sw = (signals.switch_intent_phrases as string[]) || [];
  if (sw.length) {
    score += Math.min(sw.length * 10, 20);
    notes.push(`Rate-shopping intent (${sw.length})`);
  }
  if (signals.has_loan_form) {
    score += 18;
    notes.push("Loan application form on site");
  }
  const paths = (signals.loan_intent_paths_found as string[]) || [];
  if (paths.length) score += Math.min(paths.length * 12, 24);
  score = Math.min(score, 100);
  const tier = score >= 45 ? "hot" : score >= 28 ? "warm" : "watch";
  return { score, applicant_signals: notes.slice(0, 8), tier };
}

export function interceptTier(enrichment: Record<string, unknown> | null | undefined): string | undefined {
  if (!enrichment) return undefined;
  return (enrichment.intercept_tier as string) || undefined;
}

export function isHotProspect(enrichment: Record<string, unknown> | null | undefined): boolean {
  if (!enrichment) return false;
  if (enrichment.is_loan_seeker === true) return true;
  return Number(enrichment.loan_intent_score ?? 0) >= 28;
}

export function interceptLabel(tier?: string): string {
  if (tier === "hot") return "Hot — intercept";
  if (tier === "warm") return "Warm — shopping";
  return "Watch";
}
