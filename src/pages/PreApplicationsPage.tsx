import { useCallback, useEffect, useState } from "react";
import {
  type ApplicationStatus,
  type AdminPrequalifyLink,
  type PureCapitalApplication,
  fetchAdminPrequalifyLinks,
  fetchPureCapitalApplications,
  syncPureCapitalApplications,
  updatePureCapitalApplication,
} from "../lib/api";
import { Button, EmptyState, Input, Panel, SectionTitle, Badge } from "../components/ui";
import { PreApplicationDetails } from "../components/PreApplicationDetails";
import { linkFromApplication } from "../lib/prequalApplication";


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


export function PreApplicationsPage() {
  const [apps, setApps] = useState<PureCapitalApplication[]>([]);
  const [filter, setFilter] = useState<ApplicationStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [repFilter, setRepFilter] = useState("all");
  const [reps, setReps] = useState<AdminPrequalifyLink[]>([]);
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
        source: "prequal",
        status: filter === "all" ? undefined : filter,
        q: search || undefined,
        referred_by: repFilter === "all" ? undefined : repFilter,
      });
      setApps(rows);
      setSelected((cur) => (cur && rows.some((r) => r.id === cur.id) ? cur : rows[0] ?? null));
    } finally {
      setLoading(false);
    }
  }, [filter, search, repFilter]);

  useEffect(() => {
    load().catch(console.error);
  }, [load]);

  useEffect(() => {
    fetchAdminPrequalifyLinks().then(setReps).catch(() => setReps([]));
  }, []);

  useEffect(() => {
    if (selected) {
      setNotes(selected.notes ?? "");
      setAssigned(selected.assigned_to ?? "");
    }
  }, [selected?.id]);

  async function handleSync() {
    setBusy(true);
    try {
      const r = await syncPureCapitalApplications("prequal");
      setSyncMsg(
        `Synced: ${r.imported} new, ${r.updated} updated${r.marked_processed ? `, ${r.marked_processed} marked processed` : ""}${r.error ? ` — ${r.error}` : ""}`,
      );
      await load();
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
      <SectionTitle title="Pre-Applications">
        Full prequalification applications from purecapital.us — company info, owner details, and uploaded documents. Rep-tagged links show who handed out the form.
      </SectionTitle>

      <Panel className="mb-4 flex flex-wrap items-center gap-3 p-4">
        <select
          className="field-select !mb-0 min-w-[160px] !text-xs"
          value={repFilter}
          onChange={(e) => setRepFilter(e.target.value)}
          aria-label="Filter by team member"
        >
          <option value="all">All team members</option>
          {reps.map((r) => (
            <option key={r.username} value={r.username}>{r.username}</option>
          ))}
        </select>
        <Button type="button" disabled={busy || loading} onClick={handleSync}>
          Sync prequalification inbox
        </Button>
        <span className="text-xs text-[var(--color-muted)]">
          Source: <code className="text-[var(--color-text)]">/var/www/Pure-Finance/submissions/prequalification</code>
          {" "}(<code>index.jsonl</code> + <code>leads/…/crm.json</code>)
        </span>
        {syncMsg && <span className="text-xs text-[var(--color-brand)]">{syncMsg}</span>}
      </Panel>

      <div className="mb-3 flex flex-wrap gap-2">
        <button type="button" onClick={() => setFilter("all")} className={`pipeline-tab ${filter === "all" ? "pipeline-tab-active" : ""}`}>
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
        <Input label="Search" placeholder="Name, business, email…" value={search} onChange={(e) => setSearch(e.target.value)} className="!mt-0 min-w-[200px] flex-1 max-w-xs" />
        <Button variant="ghost" className="!py-1 !text-xs" disabled={loading} onClick={() => load()}>Refresh</Button>
      </div>

      <div className="pipeline-layout" style={{ minHeight: "520px" }}>
        <Panel className="pipeline-sheet flex min-h-0 flex-col overflow-hidden p-0">
          {apps.length === 0 && !loading ? (
            <EmptyState
              title="No pre-applications yet"
              description="When a client uses a team member&apos;s personalized prequalify link, their submission appears here with the rep name attached."
            />
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="pipeline-table">
                <thead>
                  <tr>
                    <th className="pipeline-col-sticky">Applicant</th>
                    <th>Business</th>
                    <th>Link from</th>
                    <th>Rep link</th>
                    <th>Submitted</th>
                    <th>Stage</th>
                  </tr>
                </thead>
                <tbody>
                  {apps.map((a) => (
                    <tr key={a.id} onClick={() => setSelected(a)} className={selected?.id === a.id ? "pipeline-row-selected" : undefined}>
                      <td className="pipeline-col-sticky">
                        <div className="font-medium text-[var(--color-navy)]">{a.contact_name}</div>
                        <div className="text-[10px] text-[var(--color-muted)]">{a.email}</div>
                      </td>
                      <td className="max-w-[160px] truncate">{a.business_name}</td>
                      <td className="text-[11px]"><strong>{linkFromApplication(a) ?? "—"}</strong></td>
                      <td className="max-w-[140px] truncate font-mono text-[10px]">{linkFromApplication(a) ? `?rep=${linkFromApplication(a)}` : "—"}</td>
                      <td className="text-[11px] tabular-nums">{fmtDate(a.submitted_at)}</td>
                      <td><Badge variant={a.status === "new" ? "live" : "status"}>{a.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel className="pipeline-detail flex flex-col overflow-hidden">
          {selected ? (
            <>
              <div className="border-b border-[var(--color-line)] px-3 py-2">
                <p className="text-[10px] uppercase text-[var(--color-brand)]">Pre-Application · Rep link</p>
                <h2 className="text-base font-bold text-[var(--color-navy)]">{selected.business_name}</h2>
                <p className="text-sm text-[var(--color-muted)]">{selected.contact_name}</p>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2 text-sm space-y-2">
                <PreApplicationDetails application={selected} />
                <p className="text-[10px] text-[var(--color-faint)]">Source: {selected.external_file}</p>
                <label className="block pt-2">
                  <span className="text-xs font-medium">Stage</span>
                  <select className="field-select mt-1 !text-xs" value={selected.status} disabled={busy} onChange={(e) => save({ status: e.target.value as ApplicationStatus })}>
                    {STATUSES.map((s) => (<option key={s.id} value={s.id}>{s.label}</option>))}
                  </select>
                </label>
                <Input label="Assigned to" value={assigned} onChange={(e) => setAssigned(e.target.value)} onBlur={() => assigned !== (selected.assigned_to ?? "") && save({ assigned_to: assigned })} className="!text-xs" />
                <label className="block">
                  <span className="text-xs font-medium">Notes</span>
                  <textarea className="mt-1 w-full rounded border border-[var(--color-line)] p-2 text-xs" rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={() => notes !== (selected.notes ?? "") && save({ notes })} />
                </label>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-sm text-[var(--color-muted)]">Select a pre-application</div>
          )}
        </Panel>
      </div>
    </div>
  );
}
