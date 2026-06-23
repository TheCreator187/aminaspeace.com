import type { Business } from "../lib/api";
import { companySizeLabel, contactQualityLabel, contactQualityTier, getIntel, resolveContactName, resolveEmail, resolvePhone, signalLabel, type LeadEnrichment } from "../lib/leadIntel";
import { loanTypeLabel } from "../lib/loanCatalog";
import { Badge, Panel } from "./ui";

type Props = {
  lead: Pick<Business, "name" | "website" | "phone" | "email" | "city" | "state" | "lead_score" | "industry"> & {
    enrichment?: Record<string, unknown> | null;
    score_breakdown?: string[] | null;
  };
  compact?: boolean;
};

export function LeadIntelPanel({ lead, compact = false }: Props) {
  const enrichment = (lead.enrichment ?? {}) as LeadEnrichment;
  const intel = getIntel(enrichment);
  const factors = lead.score_breakdown ?? enrichment.score_factors ?? [];
  const tech = enrichment.tech_stack ?? [];
  const signals = intel?.financing_signals ?? enrichment.financing_keywords ?? [];
  const displayEmail = resolveEmail(lead.email, enrichment as Record<string, unknown>);
  const displayPhone = resolvePhone(lead.phone, enrichment as Record<string, unknown>);
  const displayContact = resolveContactName(enrichment as Record<string, unknown>);
  const sizeTier = enrichment.company_size_tier;

  if (!intel && factors.length === 0 && !tech.length) {
    return (
      <Panel className="text-sm text-[var(--color-muted)]">
        Run a new search to refresh deep intel (website scan, talking points, and signals).
      </Panel>
    );
  }

  return (
    <div className={`space-y-4 ${compact ? "" : ""}`}>
      <Panel className="border-[var(--color-brand-soft)] bg-gradient-to-b from-white to-[var(--color-brand-soft)]/40">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-brand)]">
              Intercept intelligence
            </p>
            <p className="mt-1 text-2xl font-bold tabular-nums text-[var(--color-navy)]">{lead.lead_score}</p>
            {(enrichment as LeadEnrichment).loan_intent_score != null && (
              <p className="mt-1 text-sm font-semibold text-[var(--color-brand)]">
                Intercept score: {Number((enrichment as LeadEnrichment).loan_intent_score)} / 100
                {(enrichment as LeadEnrichment).is_loan_seeker ? " · Hot prospect" : ""}
              </p>
            )}
            <p className="text-xs text-[var(--color-muted)]">Fit score (higher = better outreach target)</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {sizeTier && (
              <Badge variant={sizeTier === "small" ? "live" : sizeTier === "large" ? "status" : "default"}>
                {companySizeLabel(sizeTier)}
              </Badge>
            )}
            {contactQualityTier(enrichment as Record<string, unknown>) && (
              <Badge variant={contactQualityTier(enrichment as Record<string, unknown>) === "high" ? "live" : "default"}>
                {contactQualityLabel(contactQualityTier(enrichment as Record<string, unknown>))}
              </Badge>
            )}
          </div>
        </div>
        {factors.length > 0 && (
          <ul className="mt-3 space-y-1 border-t border-[var(--color-line)] pt-3 text-xs text-[var(--color-muted)]">
            {factors.filter((f) => !f.startsWith("total=")).map((f) => (
              <li key={f}>{f}</li>
            ))}
          </ul>
        )}
      </Panel>

      {intel?.recommended_opener && (
        <Panel>
          <p className="text-sm font-semibold text-[var(--color-navy)]">Suggested opener</p>
          <p className="mt-2 rounded-lg bg-[var(--color-panel-muted)] p-3 text-sm leading-relaxed text-[var(--color-text)] italic">
            “{intel.recommended_opener}”
          </p>
        </Panel>
      )}

      {intel?.talking_points && intel.talking_points.length > 0 && (
        <Panel>
          <p className="text-sm font-semibold text-[var(--color-navy)]">Talking points</p>
          <ul className="mt-2 list-disc space-y-2 pl-5 text-sm text-[var(--color-muted)]">
            {intel.talking_points.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </Panel>
      )}

      {((enrichment as LeadEnrichment & { loan_types_detected?: string[] }).loan_types_detected?.length ?? 0) > 0 && (
        <Panel>
          <p className="text-sm font-semibold text-[var(--color-navy)]">Loan types detected (public web)</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {((enrichment as { loan_types_detected?: string[] }).loan_types_detected || []).map((t) => (
              <Badge key={t} variant="live">{loanTypeLabel(t)}</Badge>
            ))}
          </div>
        </Panel>
      )}

      {(signals.length > 0 || tech.length > 0) && (
        <Panel>
          <p className="text-sm font-semibold text-[var(--color-navy)]">Signals detected</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {signals.map((s) => (
              <Badge key={s} variant="live">{signalLabel(s)}</Badge>
            ))}
            {enrichment.has_ecommerce && <Badge variant="live">E-commerce</Badge>}
            {tech.map((t) => (
              <Badge key={t} variant="status">{t}</Badge>
            ))}
          </div>
        </Panel>
      )}

      <Panel>
        <p className="text-sm font-semibold text-[var(--color-navy)]">Business profile</p>
        <dl className="mt-2 space-y-2 text-sm">
          {displayContact && (
            <div>
              <dt className="text-[var(--color-muted)]">Owner / contact</dt>
              <dd className="font-medium text-[var(--color-navy)]">
                {displayContact}
                {enrichment.contact_title ? (
                  <span className="ml-1 font-normal text-[var(--color-muted)]">· {enrichment.contact_title}</span>
                ) : null}
              </dd>
            </div>
          )}
          {(enrichment.contacts?.length ?? 0) > 1 && (
            <div>
              <dt className="text-[var(--color-muted)]">Additional contacts</dt>
              <dd className="text-xs text-[var(--color-muted)]">
                {enrichment.contacts!.slice(1, 4).map((c) => `${c.name}${c.title ? ` (${c.title})` : ""}`).join(" · ")}
              </dd>
            </div>
          )}
          {enrichment.registered_address && (
            <div>
              <dt className="text-[var(--color-muted)]">Registered address</dt>
              <dd className="text-xs">{enrichment.registered_address}</dd>
            </div>
          )}
          {displayEmail && (
            <div>
              <dt className="text-[var(--color-muted)]">Email</dt>
              <dd>
                <a href={`mailto:${displayEmail}`} className="text-[var(--color-brand)] hover:underline">
                  {displayEmail}
                </a>
              </dd>
            </div>
          )}
          {displayPhone && (
            <div>
              <dt className="text-[var(--color-muted)]">Phone</dt>
              <dd>{displayPhone}</dd>
            </div>
          )}
          {intel?.full_address && (
            <div>
              <dt className="text-[var(--color-muted)]">Address</dt>
              <dd>{intel.full_address}</dd>
            </div>
          )}
          {intel?.brand && (
            <div>
              <dt className="text-[var(--color-muted)]">Brand</dt>
              <dd>{intel.brand}</dd>
            </div>
          )}
          {intel?.osm_category && (
            <div>
              <dt className="text-[var(--color-muted)]">Category</dt>
              <dd className="capitalize">{String(intel.osm_category).replace(/_/g, " ")}</dd>
            </div>
          )}
          {intel?.opening_hours && (
            <div>
              <dt className="text-[var(--color-muted)]">Hours</dt>
              <dd className="text-xs">{intel.opening_hours}</dd>
            </div>
          )}
          {intel?.business_summary && (
            <div>
              <dt className="text-[var(--color-muted)]">About</dt>
              <dd className="text-[var(--color-muted)]">{intel.business_summary}</dd>
            </div>
          )}
        </dl>
        <div className="mt-4 flex flex-wrap gap-2">
          {intel?.maps_url && (
            <a
              href={intel.maps_url}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-[var(--color-line)] px-3 py-1.5 text-xs font-semibold text-[var(--color-brand)] hover:bg-[var(--color-brand-soft)]"
            >
              Open in Maps
            </a>
          )}
          {lead.website && (
            <a
              href={lead.website.startsWith("http") ? lead.website : `https://${lead.website}`}
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-[var(--color-line)] px-3 py-1.5 text-xs font-semibold text-[var(--color-brand)] hover:bg-[var(--color-brand-soft)]"
            >
              Website
            </a>
          )}
          {intel?.social_links &&
            Object.entries(intel.social_links).map(([net, url]) => (
              <a
                key={net}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg border border-[var(--color-line)] px-3 py-1.5 text-xs font-semibold capitalize text-[var(--color-brand)] hover:bg-[var(--color-brand-soft)]"
              >
                {net}
              </a>
            ))}
        </div>
      </Panel>
    </div>
  );
}
