/** Website enrichment — runs in the browser (Web Worker / optional WebGPU). */
import type { LendingProduct } from "./api";
import { detectLoanTypes } from "./loanCatalog";
import { computeInterceptScore, mergeInterceptIntoSignals } from "./loanIntercept";
import { parseHtmlDocument, type ParsedPage } from "./htmlParse";
import { extractContactsFromPage, mergeContactSignals, estimateCompanySize } from "./contactExtract";

export type LeadInput = {
  id: number;
  name: string;
  website: string | null;
  phone: string | null;
  email: string | null;
  city: string | null;
  state: string | null;
  industry: string | null;
  employee_band?: string | null;
};

export type PageSnapshot = {
  url: string;
  path?: string;
  html?: string;
  blocked?: string;
  error?: string;
};

const ECOMMERCE = /shop|cart|checkout|woocommerce|shopify|stripe\.com|buy now/i;
const TECH: Record<string, string> = { shopify: "shopify", woocommerce: "woocommerce", squarespace: "squarespace", wix: "wix", wordpress: "wordpress", react: "react", "next.js": "nextjs" };
const FINANCING = /\b(working capital|line of credit|business loan|sba(?:\s+loan)?|equipment financing|merchant cash advance|business loan)\b/gi;
const LOAN_INTENT = /\b(apply for (?:a )?(?:loan|financing|funding)|get funded|apply now|loan application|pre-qualify|prequalify)\b/gi;
const LOAN_FORM = /<form[^>]*(?:loan|financ|fund|capital|credit|apply|sba|mca)/i;
const LOAN_PATHS = ["/apply", "/financing", "/get-funded", "/loans", "/business-loans", "/working-capital"];
const PHONE = /(?:\+?1[-.\s]?)?(?:\(?\d{3}\)?[-.\s]?)\d{3}[-.\s]?\d{4}/;
const EMAIL = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

function isPublicEmail(email: string): boolean {
  const e = email.trim().toLowerCase();
  return e.includes("@") && !/(noreply|no-reply|donotreply)/.test(e);
}

function emailsFromJsonLd(html: string): string[] {
  const out: string[] = [];
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    try {
      const data = JSON.parse(m[1]);
      const items = Array.isArray(data) ? data : [data];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const em = (item as Record<string, unknown>).email;
        if (typeof em === "string" && isPublicEmail(em)) out.push(em);
      }
    } catch { /* ignore */ }
  }
  return out;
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

export function computeLoanIntentScore(signals: Record<string, unknown>): { score: number; applicant_signals: string[] } {
  let score = 0;
  const applicant_signals: string[] = [];
  const intent = (signals.loan_intent_phrases as string[]) || [];
  if (intent.length) { score += Math.min(intent.length * 12, 36); applicant_signals.push(`Loan intent language (${intent.length} phrases)`); }
  const financing = (signals.financing_keywords as string[]) || [];
  if (financing.length) { score += Math.min(financing.length * 5, 20); applicant_signals.push(`Financing keywords (${financing.length})`); }
  const paths = (signals.loan_intent_paths_found as string[]) || [];
  if (paths.length) { score += Math.min(paths.length * 15, 30); applicant_signals.push(`Public financing pages (${paths.slice(0, 3).join(", ")})`); }
  if (signals.has_loan_form) { score += 20; applicant_signals.push("Loan/financing form detected on public page"); }
  const links = Number(signals.apply_link_count) || 0;
  if (links) { score += Math.min(links * 8, 16); applicant_signals.push(`Apply/funding links (${links})`); }
  return { score: Math.min(score, 100), applicant_signals };
}

function mergePage(signals: Record<string, unknown>, html: string, parsed: ParsedPage, lead: LeadInput, pagePath: string): void {
  const text = parsed.text;
  const parts = (signals.page_text_parts as string[]) || [];
  parts.push(text);
  signals.page_text_parts = parts;
  const lower = html.toLowerCase();
  const stack = (signals.tech_stack as string[]) || [];
  for (const [needle, label] of Object.entries(TECH)) {
    if (lower.includes(needle) && !stack.includes(label)) stack.push(label);
  }
  signals.tech_stack = stack;
  if (ECOMMERCE.test(html)) signals.has_ecommerce = true;
  const fin = (signals.financing_keywords as string[]) || [];
  for (const kw of uniqueMatches(FINANCING, text, 15)) if (!fin.includes(kw)) fin.push(kw);
  signals.financing_keywords = fin;
  const intent = (signals.loan_intent_phrases as string[]) || [];
  for (const p of uniqueMatches(LOAN_INTENT, text, 12)) if (!intent.includes(p)) intent.push(p);
  signals.loan_intent_phrases = intent;
  if (LOAN_FORM.test(html)) signals.has_loan_form = true;
  signals.apply_link_count = (Number(signals.apply_link_count) || 0) + (html.match(/href=["'][^"']*(?:apply|financ|fund|pre-qual)[^"']*["']/gi) || []).length;
  if (pagePath && LOAN_PATHS.some((p) => pagePath.toLowerCase().includes(p.replace(/^\//, "")))) {
    const label = pagePath.replace(/\/$/, "").split("/").pop() || pagePath;
    const found = (signals.loan_intent_paths_found as string[]) || [];
    if (!found.includes(label)) found.push(label);
    signals.loan_intent_paths_found = found;
  }
  if (!lead.email) {
    for (const em of parsed.mailtoLinks) {
      if (isPublicEmail(em)) { signals.discovered_email = em; break; }
    }
    if (!signals.discovered_email) {
      for (const em of emailsFromJsonLd(html)) {
        if (isPublicEmail(em)) { signals.discovered_email = em; break; }
      }
    }
    if (!signals.discovered_email) {
      for (const m of text.match(EMAIL) || []) if (isPublicEmail(m)) { signals.discovered_email = m; break; }
    }
  }
  if (!lead.phone) {
    const pm = text.match(PHONE);
    if (pm) signals.discovered_phone = pm[0].trim();
  }
  mergeContactSignals(signals, extractContactsFromPage(html, text, pagePath));
}


function buildCompanyProfile(lead: LeadInput, enrichment: Record<string, unknown>): Record<string, unknown> {
  let worth = 40;
  let personal = 35;
  const sizeTier = enrichment.company_size_tier as string | undefined;
  if (sizeTier === "small" || enrichment.is_small_business_target) { worth += 18; personal += 20; }
  else if (sizeTier === "medium") { worth += 28; personal += 15; }
  else if (sizeTier === "large") { worth += 45; personal -= 10; }
  if (enrichment.has_ecommerce) { worth += 14; personal += 10; }
  if (enrichment.contact_name) { personal += 25; }
  const title = String(enrichment.contact_title || "").toLowerCase();
  if (/owner|founder|president|ceo|principal|director|member/.test(title)) personal += 18;
  if (lead.email || enrichment.discovered_email) personal += 12;
  if (lead.phone || enrichment.discovered_phone) personal += 8;
  worth = Math.max(0, Math.min(100, worth));
  personal = Math.max(0, Math.min(100, personal));
  let company_worth_tier = "micro";
  if (worth >= 75) company_worth_tier = "enterprise";
  else if (worth >= 58) company_worth_tier = "growth";
  else if (worth >= 42) company_worth_tier = "mid";
  else if (worth >= 28) company_worth_tier = "small";
  const owner_rank_score = Math.round((personal * 0.55 + worth * 0.45) * 10) / 10;
  return {
    company_worth_tier,
    company_worth_score: worth,
    personal_gains_score: personal,
    loan_capacity_tier: company_worth_tier === "micro" ? "starter" : company_worth_tier === "enterprise" ? "enterprise" : "standard",
    owner_rank_score,
  };
}

function scoreLead(lead: LeadInput, enrichment: Record<string, unknown>, _product: LendingProduct): { score: number; factors: string[] } {
  let score = 0;
  const factors: string[] = [];
  if (lead.website) { score += 10; factors.push("+10 public website"); }
  if (lead.email) { score += 15; factors.push("+15 email on file"); }
  else if (enrichment.discovered_email) { score += 8; factors.push("+8 email discovered on site"); }
  if (lead.phone) { score += 10; factors.push("+10 phone on file"); }
  else if (enrichment.discovered_phone) { score += 5; factors.push("+5 phone discovered on site"); }

  if (enrichment.contact_name) {
    score += 12;
    const title = enrichment.contact_title || "decision-maker";
    factors.push(`+12 owner/contact found (${title})`);
  }

  const sizeTier = enrichment.company_size_tier as string | undefined;
  const sizeScore = Number(enrichment.company_size_score) || 0;
  if (enrichment.is_small_business_target) {
    score += 20;
    factors.push(`+20 small business target (size score ${sizeScore})`);
  } else if (sizeTier === "small") {
    score += 14;
    factors.push("+14 likely small business");
  } else if (sizeTier === "large") {
    score -= 15;
    factors.push("-15 large/chain business (lower priority)");
  }

  const band = lead.employee_band || "";
  if (band === "1-10" || band === "11-50") {
    score += 12;
    factors.push(`+12 small business band ${band}`);
  }

  const contacts = enrichment.contacts as unknown[] | undefined;
  if (contacts && contacts.length > 1) {
    score += 4;
    factors.push(`+4 multiple contacts found (${contacts.length})`);
  }

  const intent = Number(enrichment.loan_intent_score) || 0;
  if (intent >= 50) { score += 15; factors.push(`+15 strong loan-seeker (${intent}/100)`); }
  else if (intent >= 25) { score += 8; factors.push(`+8 loan intent (${intent}/100)`); }
  if (enrichment.has_ecommerce) { score += 10; factors.push("+10 e-commerce"); }
  let ownerScore = 0;
  if (enrichment.contact_name) { ownerScore += 40; factors.push(`+40 owner: ${enrichment.contact_name}`); }
  const otitle = String(enrichment.contact_title || "").toLowerCase();
  if (/owner|founder|president|ceo|principal|director|member/.test(otitle)) {
    ownerScore += 20; factors.push(`+20 owner title (${enrichment.contact_title})`);
  }
  if (enrichment.discovered_email || lead.email) { ownerScore += 18; factors.push("+18 email"); }
  if (enrichment.discovered_phone || lead.phone) { ownerScore += 12; factors.push("+12 phone"); }
  if (enrichment.is_small_business_target) { ownerScore += 15; factors.push("+15 small business"); }
  else if (enrichment.company_size_tier === "small") { ownerScore += 10; factors.push("+10 likely small"); }
  else if (enrichment.company_size_tier === "large") { ownerScore -= 35; factors.push("-35 large/chain"); }
  if (!enrichment.contact_name) { score -= 20; factors.push("-20 no owner name yet"); }
  ownerScore = Math.max(0, Math.min(100, ownerScore));
  enrichment.owner_priority_score = ownerScore;
  const companyPart = Math.max(0, Math.min(100, score));
  const final = Math.min(Math.round((ownerScore * 0.7 + companyPart * 0.3) * 10) / 10, 100);
  factors.push(`owner=${ownerScore}`);
  factors.push(`total=${final}`);
  return { score: final, factors };
}

function buildOutreachIntel(lead: LeadInput, enrichment: Record<string, unknown>, _product: LendingProduct) {
  const points: string[] = [];
  const intent = Number(enrichment.loan_intent_score) || 0;
  if (intent >= 25) points.push(`Public website shows loan/funding intent (${intent}/100).`);
  points.push(`${lead.name} — ${lead.industry || "business"} in ${lead.city || "local market"}.`);
  const signals: string[] = [];
  for (const kw of ((enrichment.financing_keywords as string[]) || []).slice(0, 8)) signals.push(`Keyword: ${kw}`);
  if (enrichment.is_loan_seeker) signals.unshift("Loan seeker — public financing/apply language");
  if (enrichment.contact_name) points.unshift(`Reach out to ${enrichment.contact_name} (${enrichment.contact_title || "owner/decision-maker"}).`);
  if (enrichment.is_small_business_target) points.push("Small business profile — owner likely makes funding decisions.");
  return { talking_points: points.slice(0, 8), financing_signals: signals.slice(0, 12), product: _product };
}

export function enrichFromSnapshots(
  lead: LeadInput,
  pages: PageSnapshot[],
  product: LendingProduct,
  existing: Record<string, unknown> = {},
): { enrichment: Record<string, unknown>; lead_score: number; score_factors: string[] } {
  const blocked = pages.find((p) => p.blocked);
  if (blocked) {
    const { score, factors } = scoreLead(lead, existing, product);
    return { enrichment: { ...existing, enrichment_blocked: blocked.blocked, enriched_on: "client" }, lead_score: score, score_factors: factors };
  }
  const signals: Record<string, unknown> = {
    has_ecommerce: false, has_loan_form: false, tech_stack: [], financing_keywords: [], loan_intent_phrases: [],
    loan_intent_paths_found: [], apply_link_count: 0, page_text_parts: [], pages_fetched: pages.map((p) => p.url), ...existing,
  };
  for (const page of pages) {
    const crawl = (page as PageSnapshot & { domain_crawl?: Record<string, unknown> }).domain_crawl;
    if (crawl) {
      const em = crawl.discovered_email;
      if (typeof em === "string" && isPublicEmail(em)) signals.discovered_email = em;
      const ph = crawl.discovered_phone;
      if (typeof ph === "string" && ph.trim()) signals.discovered_phone = ph.trim();
      const extra = crawl.crawl_emails;
      if (Array.isArray(extra) && extra.length) signals.crawl_emails = extra.slice(0, 12);
    }
    if (!page.html) continue;
    const parsed = parseHtmlDocument(page.html);
    mergePage(signals, page.html, parsed, lead, page.path || "/");
  }
  const combined = ((signals.page_text_parts as string[]) || []).join(" ");
  delete signals.page_text_parts;
  signals.page_text_sample = combined.slice(0, 8000);
  mergeInterceptIntoSignals(signals, combined);
  const { score: loanScore, applicant_signals, tier } = computeInterceptScore(signals);
  signals.loan_intent_score = loanScore;
  signals.intercept_tier = tier;
  signals.applicant_signals = applicant_signals;
  const loanTypes = detectLoanTypes(combined, (signals.loan_intent_paths_found as string[]) || []);
  if (loanTypes.length) signals.loan_types_detected = loanTypes;
  signals.is_loan_seeker = loanScore >= 28;
  const sizeUpdate = estimateCompanySize(signals);
  const prevScore = Number(signals.company_size_score) || 0;
  const newScore = Number(sizeUpdate.company_size_score) || 0;
  if (!signals.company_size_tier || newScore >= prevScore) {
    Object.assign(signals, sizeUpdate);
  }
  signals.enriched_on = "client";
  signals.outreach_intel = buildOutreachIntel(lead, signals, product);
  Object.assign(signals, buildCompanyProfile(lead, signals));
  const { score, factors } = scoreLead(lead, signals, product);
  signals.score_factors = factors;
  return { enrichment: signals, lead_score: score, score_factors: factors };
}
