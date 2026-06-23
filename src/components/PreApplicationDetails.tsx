import type { PureCapitalApplication } from "../lib/api";
import { getPrequalFieldEntries, linkFromApplication } from "../lib/prequalApplication";
import { PreApplicationDocuments } from "./PreApplicationDocuments";

const PREQUALIFY_BASE = "https://purecapital.us/prequalify.html";

const LINK_KEYS = new Set(["Link from", "Referrer URL", "Link from (rep)", "Handed out by"]);

export function PreApplicationDetails({ application }: { application: PureCapitalApplication }) {
  const linkFrom = linkFromApplication(application);
  const entries = getPrequalFieldEntries(application).filter(([label]) => !LINK_KEYS.has(label));

  return (
    <div className="space-y-3">
      <div className="rounded-lg border-2 border-[var(--color-brand)] bg-[var(--color-brand-soft)] p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-brand)]">Link from</p>
        {linkFrom ? (
          <>
            <p className="mt-1 text-lg font-bold text-[var(--color-navy)]">{linkFrom}</p>
            <p className="mt-0.5 text-xs text-[var(--color-muted)]">Admin whose prequalify link was used for this application</p>
            <a
              href={`${PREQUALIFY_BASE}?rep=${encodeURIComponent(linkFrom)}`}
              target="_blank"
              rel="noreferrer"
              className="mt-2 block break-all font-mono text-[11px] text-[var(--color-brand)] hover:underline"
            >
              {PREQUALIFY_BASE}?rep={linkFrom}
            </a>
          </>
        ) : (
          <p className="mt-1 text-sm text-[var(--color-muted)]">
            No rep link found. The applicant may have used the form without{" "}
            <code className="text-xs">?rep=username</code> in the URL.
          </p>
        )}
      </div>

      {entries.length > 0 ? (
        <div className="rounded-lg border border-[var(--color-line)] bg-[var(--color-panel-muted)] p-3">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--color-brand)]">Full application</p>
          <dl className="mt-2 max-h-[420px] space-y-1.5 overflow-y-auto pr-1">
            {entries.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[minmax(8rem,42%)_1fr] gap-x-2 gap-y-0.5 border-b border-[var(--color-line)]/60 py-1.5 text-xs last:border-0">
                <dt className="text-[var(--color-muted)]">{label}</dt>
                <dd className="font-medium text-[var(--color-navy)] break-words">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className="text-xs text-[var(--color-muted)]">
          Application details not loaded. Rebuild the API, redeploy, and click Sync prequalification inbox.
        </p>
      )}

      <PreApplicationDocuments application={application} />
    </div>
  );
}
