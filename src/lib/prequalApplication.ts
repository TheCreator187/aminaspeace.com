import type { PureCapitalApplication } from "./api";

const REP_FROM_URL = /[?&]rep=([a-zA-Z0-9_]+)/i;

export function getPrequalFieldEntries(app: PureCapitalApplication): [string, string][] {
  const fields = app.prequal_fields ?? {};
  return Object.entries(fields).filter(([, v]) => v && v.trim());
}

export function getLeadPayload(app: PureCapitalApplication): Record<string, unknown> {
  const raw = app.raw_payload;
  if (!raw) return {};
  const lead = raw.lead_json;
  if (lead && typeof lead === "object" && !Array.isArray(lead)) {
    return lead as Record<string, unknown>;
  }
  return raw as Record<string, unknown>;
}

export function linkFromApplication(app: PureCapitalApplication): string | null {
  if (app.link_from?.trim()) return app.link_from.trim();
  if (app.referred_by?.trim()) return app.referred_by.trim();
  const pf = app.prequal_fields?.["Link from"];
  if (pf?.trim()) return pf.trim();
  const lead = getLeadPayload(app);
  const direct = lead.referred_by ?? lead.handed_out_by;
  if (typeof direct === "string" && direct.trim()) return direct.trim();
  const referrer = lead.referrer ?? app.raw_payload?.referrer;
  if (typeof referrer === "string") {
    const match = referrer.match(REP_FROM_URL);
    if (match?.[1]) return match[1];
  }
  return null;
}

export function str(value: unknown): string {
  if (value == null || value === "") return "—";
  return String(value);
}

type DetailRow = { label: string; value: string };

export function detailRows(lead: Record<string, unknown>, pairs: [string, string][]): DetailRow[] {
  return pairs.map(([key, label]) => ({ label, value: str(lead[key]) }));
}

export const COMPANY_FIELDS: [string, string][] = [
  ["business_legal_name", "Legal name"],
  ["dba", "DBA"],
  ["industry", "Industry"],
  ["industry_other", "Industry (other)"],
  ["legal_entity", "Entity type"],
  ["legal_entity_other", "Entity (other)"],
  ["business_start_date", "Start date"],
  ["ein", "EIN"],
  ["website", "Website"],
  ["company_street", "Street"],
  ["company_city", "City"],
  ["company_state", "State"],
  ["company_zip", "ZIP"],
  ["contact_method", "Preferred contact"],
  ["business_email", "Business email"],
  ["business_phone", "Business phone"],
];

export const OWNER_FIELDS: [string, string][] = [
  ["owner_first_name", "First name"],
  ["owner_last_name", "Last name"],
  ["ownership_pct", "Ownership %"],
  ["owner_dob", "Date of birth"],
  ["owner_ssn_last4", "SSN last 4"],
  ["owner_street", "Street"],
  ["owner_city", "City"],
  ["owner_state", "State"],
  ["owner_zip", "ZIP"],
  ["owner_email", "Email"],
  ["owner_mobile", "Mobile"],
  ["owner_fico", "FICO"],
  ["owner_signature_name", "Signature (typed name)"],
];

export const CO_OWNER_FIELDS: [string, string][] = [
  ["co_owner_first_name", "First name"],
  ["co_owner_last_name", "Last name"],
  ["co_ownership_pct", "Ownership %"],
  ["co_owner_dob", "Date of birth"],
  ["co_owner_ssn_last4", "SSN last 4"],
  ["co_owner_street", "Street"],
  ["co_owner_city", "City"],
  ["co_owner_state", "State"],
  ["co_owner_zip", "ZIP"],
  ["co_owner_email", "Email"],
  ["co_owner_mobile", "Mobile"],
  ["co_owner_fico", "FICO"],
  ["co_owner_signature_name", "Signature (typed name)"],
];
