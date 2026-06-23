/** PSF agreement & client email drafts for Pure Capital (internal — not legal advice). */

import { formatUsd } from "./loanCalculator";

export type PsfProduct =
  | "loc"
  | "term"
  | "mca"
  | "equipment"
  | "real_estate"
  | "other";

export type PsfFormInput = {
  agreementDate: string;
  businessLegalName: string;
  dba: string;
  businessAddress: string;
  cityStateZip: string;
  ownerName: string;
  ownerTitle: string;
  ownerEmail: string;
  ownerPhone: string;
  product: PsfProduct;
  projectedFundingAmount: number;
  psfPercent: number;
  repName: string;
  repEmail: string;
  repPhone: string;
  includeAchClause: boolean;
  reviewDays: number;
  providerName: string;
  providerAddress: string;
};

export const PSF_DEFAULTS: PsfFormInput = {
  agreementDate: new Date().toISOString().slice(0, 10),
  businessLegalName: "",
  dba: "",
  businessAddress: "",
  cityStateZip: "",
  ownerName: "",
  ownerTitle: "Owner / Authorized Representative",
  ownerEmail: "",
  ownerPhone: "",
  product: "loc",
  projectedFundingAmount: 250000,
  psfPercent: 10,
  repName: "",
  repEmail: "",
  repPhone: "",
  includeAchClause: true,
  reviewDays: 14,
  providerName: "Pure Capital US LLC",
  providerAddress: "New York, NY · info@purecapital.us · (347) 201-2166",
};

const PRODUCT_LABELS: Record<PsfProduct, string> = {
  loc: "Business line of credit (LOC)",
  term: "Business term loan",
  mca: "Merchant cash advance (MCA)",
  equipment: "Equipment financing",
  real_estate: "Commercial real estate / asset-backed",
  other: "Commercial finance (as described in offer)",
};

export function calcPsfAmount(funding: number, percent: number): number {
  if (funding <= 0 || percent <= 0) return 0;
  return Math.round(funding * (percent / 100) * 100) / 100;
}

function clientBlock(input: PsfFormInput): string {
  const dba = input.dba.trim();
  const name = input.businessLegalName.trim() || "[Business legal name]";
  const line = dba ? `${name} DBA ${dba}` : name;
  const addr = [input.businessAddress, input.cityStateZip].filter(Boolean).join(", ") || "[Business address]";
  return `${line}\n${addr}\n${input.ownerName.trim() || "[Owner name]"} — ${input.ownerTitle.trim() || "Authorized representative"}`;
}

function formatAgreementDate(iso: string): string {
  if (!iso) return "[Date]";
  const d = new Date(iso + "T12:00:00");
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
}

export function buildPsfAgreement(input: PsfFormInput): string {
  const pct = Math.min(100, Math.max(0, input.psfPercent));
  const funding = Math.max(0, input.projectedFundingAmount);
  const psfDue = calcPsfAmount(funding, pct);
  const productLabel = PRODUCT_LABELS[input.product];
  const review = input.reviewDays > 0 ? input.reviewDays : 14;
  const provider = input.providerName.trim() || "Pure Capital US LLC";
  const providerAddr = input.providerAddress.trim() || "[Provider address]";

  const achBlock = input.includeAchClause
    ? `7. ACH authorization. Client authorizes a one-time ACH debit for the PSF only after funding proceeds are deposited to Client's designated account. The debit shall not exceed the PSF calculated under Section 2 and shall match the funded amount on the closing statement.`
    : `7. Payment. PSF is due within five (5) business days of funding settlement unless otherwise agreed in writing.`;

  return `PROFESSIONAL SERVICE FEE AGREEMENT

Effective date: ${formatAgreementDate(input.agreementDate)}

PARTIES

Client:
${clientBlock(input)}

Provider:
${provider}
${providerAddr}

1. Services. Provider will use commercially reasonable efforts to identify avenues for funding sources and ${productLabel} options suitable for Client's stated needs, including packaging, presentation, and coordination through offer stage.

2. Professional Service Fee (PSF). Upon successful consummation of funding or a funding credit facility that Client accepts ("Funding"), Client agrees to pay Provider a one-time PSF equal to ${pct}% of the Funding or Funding Credit Amount actually received by Client.

3. Performance-based. The PSF is payable only upon successful consummation of services. If Provider does not secure a funding source that Client accepts, the PSF is $0.00.

4. Cap. The PSF is mathematically tied to the funded amount stated on final funding documents and shall not exceed ${pct}% of that amount. This is not a blank-check authorization for unrelated debits.

5. Offer review. After PSF execution and generation of a formal offer, Client has ${review} calendar days to review rates, amounts, and repayment terms before accepting any offer.

6. No obligation to accept. This Agreement is a service contract, not a loan commitment. Client may decline any offer without penalty beyond the performance-based PSF rules in Sections 2-3.

${achBlock}

8. Projected illustration (non-binding). Based on a projected Funding of ${formatUsd(funding)}, estimated PSF at ${pct}% would be approximately ${formatUsd(psfDue)}. Final PSF is calculated on actual funded amount.

9. Independent advice. Client may have this Agreement reviewed by counsel or accountant before signing.

10. Entire agreement. This document supersedes prior verbal understandings regarding the PSF for this engagement. Amendments require written signature of both parties.

SIGNATURES

Client: _________________________________  Date: __________
${input.ownerName.trim() || "Authorized signer"} — ${input.businessLegalName.trim() || "[Business]"}

Provider: _________________________________  Date: __________
${input.repName.trim() || "[Pure Capital representative]"} — ${provider}
`;
}

export function buildPsfClientEmail(input: PsfFormInput): string {
  const first = (input.ownerName.trim().split(/\s+/)[0] || "there").replace(/,$/, "");
  const pct = Math.min(100, Math.max(0, input.psfPercent));
  const funding = Math.max(0, input.projectedFundingAmount);
  const psfDue = calcPsfAmount(funding, pct);
  const review = input.reviewDays > 0 ? input.reviewDays : 14;
  const rep = input.repName.trim() || "[Your name]";
  const repEmail = input.repEmail.trim();
  const repPhone = input.repPhone.trim();
  const sig = [rep, repPhone, repEmail].filter(Boolean).join(" · ");

  return `Subject: Pure Capital — PSF agreement & next steps (${input.businessLegalName.trim() || "your file"})

Hi ${first},

Thank you for moving forward with Pure Capital. Attached is the Professional Service Fee (PSF) agreement for your review.

Quick protections built into this agreement:
• Performance-based: PSF is due only if we secure funding you accept — otherwise $0.
• Amount capped at ${pct}% of the actual funded amount (illustration on ${formatUsd(funding)} ≈ ${formatUsd(psfDue)}).
• ${review}-day review window on any formal offer before you commit.
• No obligation to accept: if terms are not right, you simply decline the offer.

The PSF is signed before we move to the official offer stage — it establishes our working relationship and protects the funding avenues we bring to you. Every offer will be in writing for you and your advisor to review.

${input.includeAchClause ? "ACH on the agreement is only for the one-time PSF after funding lands in your account — not an open-ended debit authorization.\n" : ""}
Please review with your accountant or attorney. I am happy to jump on a short call to walk through the comparison vs. back-loaded junk fees if helpful.

Best regards,
${sig || rep}
`;
}

export function buildPsfSummaryLine(input: PsfFormInput): string {
  const pct = input.psfPercent;
  const amt = calcPsfAmount(input.projectedFundingAmount, pct);
  return `PSF ${pct}% on ${formatUsd(input.projectedFundingAmount)} → ${formatUsd(amt)} (estimate)`;
}
