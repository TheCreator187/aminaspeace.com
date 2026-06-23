import type { PureCapitalApplication } from "./api";

export function isSpamLead(app: PureCapitalApplication): boolean {
  const payload = app.raw_payload;
  if (payload && typeof payload === "object" && payload.spam_flagged === true) return true;
  if ((app.notes ?? "").startsWith("Auto-flagged spam:")) return true;
  return false;
}

export function spamReasons(app: PureCapitalApplication): string[] {
  const payload = app.raw_payload;
  if (payload && typeof payload === "object" && Array.isArray(payload.spam_reasons)) {
    return payload.spam_reasons.filter((r): r is string => typeof r === "string");
  }
  return [];
}

/** Prefer business name in lists when contact name is garbage spam text. */
export function leadListTitle(app: PureCapitalApplication): string {
  if (isSpamLead(app) && app.business_name && app.business_name !== "Unknown business") {
    return app.business_name;
  }
  return app.contact_name || app.business_name || "Unknown";
}

export function leadListSubtitle(app: PureCapitalApplication): string {
  if (isSpamLead(app)) return "Likely spam submission";
  const email = app.email;
  if (email && !email.includes("@applications.purecapital.local")) return email;
  return app.phone ?? "No contact info";
}
