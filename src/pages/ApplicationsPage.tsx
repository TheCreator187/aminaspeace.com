import { useCallback, useEffect, useState } from "react";
import {
  type ApplicationStatus,
  type PureCapitalApplication,
  fetchPureCapitalApplications,
  syncPureCapitalApplications,
  updatePureCapitalApplication,
  deletePureCapitalApplication,
} from "../lib/api";
import { Button, EmptyState, Input, Panel, SectionTitle, Badge } from "../components/ui";
import { WebsiteLeadDetails } from "../components/WebsiteLeadDetails";
import { isSpamLead, leadListSubtitle, leadListTitle } from "../lib/spamLead";

const STATUSES: { id: ApplicationStatus; label: string }[] = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "qualified", label: "Qualified" },
  { id: "proposal", label: "Proposal" },
  { id: "won", label: "Won" },
  { id: "lost", label: "Lost" },
];

function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  } catch {
    return iso;
  }
}

function fmtDateShort(iso: string | null | undefined) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch {
    return iso;
  }
}

function displayEmail(email: string | null | undefined) {
  if (!email || email.includes("@applications.purecapital.local")) return null;
  return email;
}

export function ApplicationsPage() {
  const [apps, setApps] = useState<PureCapitalApplication[]>([]);
  const [filter, setFilter] = useState<ApplicationStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<PureCapitalApplication | null>(null);
  const [notes, setNotes] = useState("");
  const [assigned, setAssigned] = useState("");
  const [busy, setBusy] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await fetchPureCapitalApplications({
        sync: true,
        source: "website",
        status: filter === "all" ? undefined : filter,
        q: search || undefined,
      });
      setApps(rows);
      setSelected((cur) => (cur && rows.some((r) => r.id === cur.id) ? cur : rows[0] ?? null));
    } finally {
      setLoading(false);
    }
  }, [filter, search]);

  useEffect(() => {
    load().catch(console.error);
  }, [load]);

  useEffect(() => {
    if (selected) {
      setNotes(selected.notes ?? "");
      setAssigned(selected.assigned_to ?? "");
    }
  }, [selected?.id]);

  async function handleSync() {
    setBusy(true);
    try {
      const r = await syncPureCapitalApplications("legacy");
      setSyncMsg(`Synced: ${r.imported} new, ${r.updated} updated${r.error ? ` — ${r.error}` : ""}`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!selected) return;
    if (!window.confirm(`Delete this website lead (${selected.business_name || selected.contact_name})? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await deletePureCapitalApplication(selected.id);
      const remaining = apps.filter((a) => a.id !== selected.id);
      setApps(remaining);
      setSelected(remaining[0] ?? null);
    } finally {
      setBusy(false);
    }
  }

  async function save(patch: { status?: ApplicationStatus; notes?: string; assigned_to?: string }) {
    if (!selected) return;
    setBusy(true);
    try {
      const updated = await updatePureCapitalApplication(selected.id, patch);
      setApps((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      setSelected(updated);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1400px]">
      <SectionTitle title="Website Leads">
        Direct website loan inquiries from purecapital.us (legacy JSON submissions). Full prequalification applications with document uploads are in Pre-Applications.
      </SectionTitle>

      <Panel className="website-leads-sync mb-4 p-4">
        <div className="website-leads-sync-actions">
          <Button type="button" disabled={busy || loading} onClick={handleSync}>
            Sync website leads
          </Button>
          {syncMsg ? <span className="website-leads-sync-msg">{syncMsg}</span> : null}
        </div>
        <p className="website-leads-sync-meta">
          Source: <code>/var/www/Pure-Finance/submissions</code> (legacy <code>*.json</code> website leads)
        </p>
      </Panel>

      <Panel className="pipeline-toolbar mb-3 p-3">
        <div className="website-leads-filters" role="tablist" aria-label="Filter by stage">
          <button
            type="button"
            onClick={() => setFilter("all")}
            className={`pipeline-tab ${filter === "all" ? "pipeline-tab-active" : ""}`}
          >
            All <span className="tabular-nums">{apps.length}</span>
          </button>
          {STATUSES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setFilter(filter === s.id ? "all" : s.id)}
              className={`pipeline-tab ${filter === s.id ? "pipeline-tab-active" : ""}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="website-leads-search-row">
          <input
            type="search"
            className="pipeline-search website-leads-search"
            placeholder="Search name, business, email…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search website leads"
          />
          <Button variant="ghost" className="website-leads-refresh !py-1 !text-xs shrink-0" disabled={loading} onClick={() => load()}>
            {loading ? "Loading…" : "Refresh"}
          </Button>
        </div>
      </Panel>

      <div className={`pipeline-layout website-leads-layout${selected ? " pipeline-detail-open" : ""}`}>
        <Panel className="pipeline-sheet flex min-h-0 flex-col overflow-hidden p-0">
          {loading && apps.length === 0 ? (
            <div className="px-4 py-8 text-sm text-[var(--color-muted)]">Loading website leads…</div>
          ) : apps.length === 0 ? (
            <EmptyState
              title="No website leads yet"
              description="Direct purecapital.us submissions appear here. Team prequalify link submissions are under Pre-Applications."
            />
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="pipeline-table website-leads-table">
                <thead>
                  <tr>
                    <th className="pipeline-col-sticky wl-col-applicant">Applicant</th>
                    <th className="wl-col-business">Business</th>
                    <th className="wl-col-phone">Phone</th>
                    <th className="wl-col-funding">Funding</th>
                    <th className="wl-col-date">Submitted</th>
                    <th className="wl-col-stage">Stage</th>
                  </tr>
                </thead>
                <tbody>
                  {apps.map((a) => {
                    const email = displayEmail(a.email);
                    const spam = isSpamLead(a);
                    return (
                      <tr
                        key={a.id}
                        onClick={() => setSelected(a)}
                        className={`${selected?.id === a.id ? "pipeline-row-selected" : ""}${spam ? " website-lead-row-spam" : ""}`.trim() || undefined}
                      >
                        <td className="pipeline-col-sticky wl-col-applicant">
                          <div className="wl-cell-primary">{leadListTitle(a)}</div>
                          <div className={`wl-cell-secondary${spam ? " wl-cell-spam" : ""}`}>{leadListSubtitle(a)}</div>
                          {!spam && email ? (
                            <a
                              href={`mailto:${email}`}
                              className="wl-cell-secondary wl-cell-link"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {email}
                            </a>
                          ) : null}
                        </td>
                        <td className="wl-col-business">
                          <div className="wl-cell-primary" title={a.business_name ?? undefined}>
                            {a.business_name || "—"}
                          </div>
                          {a.loan_type ? <div className="wl-cell-secondary">{a.loan_type}</div> : null}
                        </td>
                        <td className="wl-col-phone">
                          <span className="wl-cell-mono">{a.phone || "—"}</span>
                        </td>
                        <td className="wl-col-funding">
                          <div className="wl-cell-primary">{a.funding_amount || "—"}</div>
                        </td>
                        <td className="wl-col-date">
                          <span className="wl-cell-date" title={fmtDate(a.submitted_at)}>
                            {fmtDateShort(a.submitted_at)}
                          </span>
                        </td>
                        <td className="wl-col-stage">
                          {spam ? <Badge variant="danger">spam</Badge> : null}
                          <Badge variant={a.status === "new" && !spam ? "live" : "status"}>{a.status}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="pipeline-detail flex flex-col overflow-hidden">
          {selected ? (
            <>
              <div className="pipeline-detail-header border-b border-[var(--color-line)]">
                <button type="button" className="pipeline-detail-close" onClick={() => setSelected(null)}>
                  ← Back to list
                </button>
                <p className="website-lead-detail-eyebrow">purecapital.us</p>
                <h2>{leadListTitle(selected)}</h2>
                <p className="website-lead-detail-subtitle">{isSpamLead(selected) ? "Likely spam — not a real applicant" : selected.contact_name}</p>
              </div>

              <div className="pipeline-detail-body min-h-0 flex-1 overflow-y-auto">
                <WebsiteLeadDetails application={selected} />
              </div>

              <div className="website-lead-actions">
                <div className="website-lead-actions-toolbar">
                  <Button type="button" variant="danger" className="!py-1 !text-xs" disabled={busy} onClick={handleDelete}>
                    Delete lead
                  </Button>
                </div>
                <label className="website-lead-action-field">
                  <span>Stage</span>
                  <select
                    className="field-select !text-sm"
                    value={selected.status}
                    disabled={busy}
                    onChange={(e) => save({ status: e.target.value as ApplicationStatus })}
                  >
                    {STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </label>
                <Input
                  label="Assigned to"
                  value={assigned}
                  onChange={(e) => setAssigned(e.target.value)}
                  onBlur={() => assigned !== (selected.assigned_to ?? "") && save({ assigned_to: assigned })}
                  className="website-lead-action-field !text-sm"
                />
                <label className="website-lead-action-field">
                  <span>Notes</span>
                  <textarea
                    className="website-lead-notes"
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    onBlur={() => notes !== (selected.notes ?? "") && save({ notes })}
                  />
                </label>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-sm text-[var(--color-muted)]">
              Select a lead to view details
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
