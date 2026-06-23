export type OutreachIntel = {
  contact_quality?: "high" | "medium" | "low";
  financing_signals?: string[];
  talking_points?: string[];
  recommended_opener?: string;
  maps_url?: string;
  social_links?: Record<string, string>;
  business_summary?: string;
  full_address?: string;
  osm_category?: string;
  brand?: string;
  opening_hours?: string;
  score_factors?: string[];
};

export type ContactEntry = { name: string; title?: string; source?: string };

export type LeadEnrichment = {
  outreach_intel?: OutreachIntel;
  score_factors?: string[];
  tech_stack?: string[];
  has_ecommerce?: boolean;
  social_links?: Record<string, string>;
  financing_keywords?: string[];
  json_ld?: Record<string, unknown>;
  osm?: Record<string, unknown>;
  page_signals?: { meta_description?: string; title?: string };
  loan_intent_score?: number;
  is_loan_seeker?: boolean;
  applicant_signals?: string[];
  contact_name?: string;
  contact_title?: string;
  contacts?: ContactEntry[];
  company_size_tier?: string;
  company_size_score?: number;
  is_small_business_target?: boolean;
  company_worth_tier?: string;
  company_worth_score?: number;
  personal_gains_score?: number;
  loan_capacity_tier?: string;
  owner_rank_score?: number;
  company_registry?: Record<string, unknown>;
  registered_address?: string;
  business_info?: Record<string, unknown>;
};

export function getIntel(enrichment: Record<string, unknown> | null | undefined): OutreachIntel | null {
  if (!enrichment) return null;
  const intel = enrichment.outreach_intel as OutreachIntel | undefined;
  if (intel) return intel;
  return null;
}

export function contactQualityLabel(q?: string | { tier?: string }): string {
  if (q && typeof q === "object") q = q.tier;

  if (q === "high") return "Strong — phone, email, or web";
  if (q === "medium") return "Fair — some contact paths";
  if (q === "low") return "Weak — research before calling";
  return "Unknown";
}

export function signalLabel(s: string): string {
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export function contactQualityTier(enrichment: Record<string, unknown> | null | undefined): string | undefined {
  const intel = getIntel(enrichment);
  const cq = intel?.contact_quality;
  if (typeof cq === "string") return cq;
  if (cq && typeof cq === "object" && "tier" in cq) return String((cq as { tier?: string }).tier);
  return undefined;
}

export function resolveEmail(
  email: string | null | undefined,
  enrichment?: Record<string, unknown> | null,
): string | null {
  const direct = email?.trim();
  if (direct) return direct;
  if (!enrichment) return null;
  for (const key of ["discovered_email", "json_ld_email"]) {
    const v = enrichment[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  const jld = enrichment.json_ld as Record<string, unknown> | undefined;
  if (jld && typeof jld.email === "string" && jld.email.trim()) return jld.email.trim();
  return null;
}

export function resolvePhone(
  phone: string | null | undefined,
  enrichment?: Record<string, unknown> | null,
): string | null {
  const direct = phone?.trim();
  if (direct) return direct;
  if (!enrichment) return null;
  for (const key of ["discovered_phone", "json_ld_telephone"]) {
    const v = enrichment[key];
    if (typeof v === "string" && v.trim()) return v.trim();
  }
  return null;
}


export function resolveContactName(enrichment?: Record<string, unknown> | null): string | null {
  if (!enrichment) return null;
  const direct = enrichment.contact_name;
  if (typeof direct === "string" && direct.trim()) return direct.trim();
  const contacts = enrichment.contacts as ContactEntry[] | undefined;
  if (contacts?.[0]?.name) return contacts[0].name;
  const intel = getIntel(enrichment);
  const cq = intel?.contact_quality;
  if (cq && typeof cq === "object" && "contact_name" in cq) {
    const n = (cq as { contact_name?: string }).contact_name;
    if (n?.trim()) return n.trim();
  }
  return null;
}

export function companySizeLabel(tier?: string): string {
  if (tier === "small") return "Small business — priority target";
  if (tier === "medium") return "Mid-size business";
  if (tier === "large") return "Large/chain — lower priority";
  return "Size unknown";
}
