import type { PureCapitalApplication } from "../lib/api";
import type { ReactNode } from "react";
import { isSpamLead, spamReasons } from "../lib/spamLead";

function displayEmail(email: string | null | undefined) {
  if (!email || email.includes("@applications.purecapital.local")) return null;
  return email;
}

function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  if (children == null || children === "" || children === "—") return null;
  return (
    <div className="website-lead-detail-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function WebsiteLeadDetails({ application }: { application: PureCapitalApplication }) {
  const spam = isSpamLead(application);
  const reasons = spamReasons(application);
  const email = displayEmail(application.email);
  const location = [application.city, application.state, application.zip_code].filter(Boolean).join(", ");

  return (
    <div className="website-lead-details">
      {spam ? (
        <div className="website-lead-spam-alert" role="alert">
          <strong>Likely spam</strong>
          <p>This submission looks like a bot or scam lead (URLs, disposable email, or automated browser). Do not reply or click links in the contact field.</p>
          {reasons.length > 0 ? <p className="website-lead-spam-reasons">Flags: {reasons.join(", ")}</p> : null}
        </div>
      ) : null}
      <dl>
        <DetailRow label="Contact">{application.contact_name}</DetailRow>
        <DetailRow label="Email">
          {email ? (
            <a href={`mailto:${email}`} className="text-[var(--color-brand)] hover:underline break-all">
              {email}
            </a>
          ) : null}
        </DetailRow>
        <DetailRow label="Phone">{application.phone}</DetailRow>
        <DetailRow label="Business">{application.business_name}</DetailRow>
        <DetailRow label="Location">{location || null}</DetailRow>
        <DetailRow label="Funding amount">{application.funding_amount}</DetailRow>
        <DetailRow label="Loan type">{application.loan_type}</DetailRow>
        <DetailRow label="Purpose">{application.funds_purpose}</DetailRow>
        <DetailRow label="Monthly revenue">{application.monthly_revenue}</DetailRow>
        <DetailRow label="Years in business">{application.years_in_business}</DetailRow>
        <DetailRow label="Business type">{application.business_type}</DetailRow>
        <DetailRow label="EIN">{application.ein}</DetailRow>
        {application.ssn_last4 ? (
          <DetailRow label="SSN (last 4)">••••{application.ssn_last4}</DetailRow>
        ) : null}
      </dl>

      {application.message ? (
        <div className="website-lead-message">
          <p className="website-lead-message-label">Message</p>
          <p>{application.message}</p>
        </div>
      ) : null}

      {application.external_file ? (
        <p className="website-lead-source-file">Source file: {application.external_file}</p>
      ) : null}
    </div>
  );
}
