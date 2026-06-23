import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import {
  type CrmLead,
  type CrmStatus,
  type PipelineStats,
  createManualLead,
  deleteCrmLead,
  deleteCrmLeadsBulk,
  fetchCrmLeads,
  fetchPipeline,
  interceptLabel,
  interceptTier,
  isLoanSeeker,
  loanIntentScore,
  logCrmActivity,
  updateCrmLead,
  exportPipelineCsvBlob,
  importPipelineCsv,
  fetchTeamUsers,
  type TeamUser,
} from "../lib/api";
import { LeadIntelPanel } from "../components/LeadIntelPanel";
import { copyEmailsForBulkSend } from "../lib/bulkEmail";
import { resolveEmail, resolvePhone } from "../lib/leadIntel";
import { Button, EmptyState, Input, Panel } from "../components/ui";
import { useVoip } from "../components/voip/VoipProvider";

const STATUSES: { id: CrmStatus; label: string }[] = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "qualified", label: "Qualified" },
  { id: "proposal", label: "Proposal" },
  { id: "won", label: "Won" },
  { id: "lost", label: "Lost" },
];

function stageLabel(status: CrmStatus): string {
  return STATUSES.find((s) => s.id === status)?.label ?? status;
}

function signalSummary(enr: Record<string, unknown> | null): string {
  if (!enr) return "";
  const parts: string[] = [];
  const brands = (enr.lender_brands_mentioned as string[]) || [];
  if (brands.length) parts.push(brands[0]);
  const active = (enr.active_application_phrases as string[]) || [];
  if (active.length) parts.push("Applying");
  const current = (enr.current_loan_phrases as string[]) || [];
  if (current.length) parts.push("Has loan");
  const comp = (enr.competitor_lender_mentions as string[]) || [];
  if (comp.length && !brands.length) parts.push("Other lender");
  return parts.slice(0, 2).join(" · ") || (isLoanSeeker(enr) ? "Funding signals" : "");
}


function confirmEraseLeads(ids: number[], leadsList: CrmLead[], eraseAll: boolean): boolean {
  const names = ids
    .map((id) => leadsList.find((l) => l.id === id)?.name)
    .filter((n): n is string => Boolean(n));
  if (eraseAll) {
    return confirm(
      `WARNING: You are about to permanently erase ALL ${ids.length} listing${ids.length === 1 ? "" : "s"} in the pipeline.\n\nThis action cannot be undone. Do you want to continue?`,
    );
  }
  if (ids.length === 1 && names[0]) {
    return confirm(
      `You are about to permanently remove this listing:\n\n"${names[0]}"\n\nThis cannot be undone. Continue?`,
    );
  }
  const preview = names.slice(0, 6).map((n) => `• ${n}`).join("\n");
  const more = names.length > 6 ? `\n…and ${names.length - 6} more.` : "";
  return confirm(
    `You are about to permanently remove ${ids.length} listing${ids.length === 1 ? "" : "s"}:\n\n${preview}${more}\n\nThis cannot be undone. Continue?`,
  );
}


export function CrmPage() {
  const { user, isAdmin } = useAuth();
  const { openDialer } = useVoip();
  const [pipeline, setPipeline] = useState<PipelineStats | null>(null);
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [filter, setFilter] = useState<CrmStatus | "all">("all");
  const [hotOnly, setHotOnly] = useState(false);
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [assignedTo, setAssignedTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const notesLeadId = useRef<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showManual, setShowManual] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [importBusy, setImportBusy] = useState(false);
  const [importMsg, setImportMsg] = useState("");
  const csvInputRef = useRef<HTMLInputElement>(null);
  const [importTargetUser, setImportTargetUser] = useState("");
  const [teamUsers, setTeamUsers] = useState<TeamUser[]>([]);
  const [emailCopyMsg, setEmailCopyMsg] = useState("");
  const [manualBusy, setManualBusy] = useState(false);
  const [manualError, setManualError] = useState("");
  const [manual, setManual] = useState({
    name: "",
    city: "",
    state: "",
    phone: "",
    email: "",
    website: "",
    industry: "",
    source_note: "",
    crm_notes: "",
    assigned_to: "",
  });

  useEffect(() => {
    if (!isAdmin) return;
    fetchTeamUsers()
      .then((rows) => setTeamUsers(rows.filter((u) => u.is_active)))
      .catch(() => setTeamUsers([]));
  }, [isAdmin]);

  const selected = useMemo(
    () => (selectedId != null ? leads.find((l) => l.id === selectedId) ?? null : null),
    [leads, selectedId],
  );

  const load = useCallback(async () => {
    setLoadingList(true);
    try {
      const [p, l] = await Promise.all([
        fetchPipeline(),
        fetchCrmLeads({
          status: filter === "all" ? undefined : filter,
          q: searchDebounced || undefined,
          live_only: true,
          hot_prospects_only: hotOnly,
          min_loan_intent: 28,
          limit: 500,
        }),
      ]);
      setPipeline(p);
      setLeads(l);
      setSelectedIds(new Set());
      setSelectedId((current) =>
        current != null && !l.some((x) => x.id === current) ? null : current,
      );
    } finally {
      setLoadingList(false);
    }
  }, [filter, searchDebounced, hotOnly]);

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    load().catch(console.error);
  }, [load]);

  useEffect(() => {
    if (!selected) {
      notesLeadId.current = null;
      setNotes("");
      setAssignedTo("");
      return;
    }
    if (notesLeadId.current !== selected.id) {
      notesLeadId.current = selected.id;
      setNotes(selected.crm_notes ?? "");
      setAssignedTo(selected.assigned_to ?? "");
    }
  }, [selected]);



  async function copyBulkEmails(useSelection: boolean) {
    const pool = useSelection && someSelected
      ? leads.filter((l) => selectedIds.has(l.id))
      : leads;
    setEmailCopyMsg("");
    try {
      const r = await copyEmailsForBulkSend(pool);
      if (!r.ok) {
        setEmailCopyMsg("No email addresses found in this list.");
        return;
      }
      const skip = r.skipped > 0 ? ` (${r.skipped} listing${r.skipped === 1 ? "" : "s"} without email)` : "";
      setEmailCopyMsg(`Copied ${r.count} address${r.count === 1 ? "" : "es"} — paste into the To field${skip}`);
      setTimeout(() => setEmailCopyMsg(""), 6000);
    } catch {
      setEmailCopyMsg("Could not copy — check browser clipboard permission.");
    }
  }


  async function uploadPipelineCsv(file: File) {
    setImportBusy(true);
    setImportMsg("");
    try {
      const target = isAdmin && importTargetUser ? importTargetUser : undefined;
      const result = await importPipelineCsv(file, target);
      const errNote = result.errors.length ? ` (${result.errors.length} warning${result.errors.length === 1 ? "" : "s"})` : "";
      const skipNote = result.skipped > 0 ? `, ${result.skipped} skipped` : "";
      const who = result.target_username && result.target_username !== user ? ` to ${result.target_username}'s pipeline` : "";
      setImportMsg(`Imported ${result.imported} listing${result.imported === 1 ? "" : "s"}${who}${skipNote}${errNote}`);
      if (result.errors.length) {
        console.warn("CSV import warnings:", result.errors);
      }
      await load();
      setTimeout(() => setImportMsg(""), 8000);
    } catch (e) {
      console.error(e);
      alert(e instanceof Error ? e.message : "CSV import failed");
    } finally {
      setImportBusy(false);
      if (csvInputRef.current) csvInputRef.current.value = "";
    }
  }

  function onCsvFilePicked(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      alert("Please choose a .csv file");
      e.target.value = "";
      return;
    }
    void uploadPipelineCsv(file);
  }

  async function downloadPipelineCsv() {
    setExportBusy(true);
    try {
      const blob = await exportPipelineCsvBlob({
        status: filter === "all" ? undefined : filter,
        q: searchDebounced || undefined,
        hot_prospects_only: hotOnly,
        min_loan_intent: 28,
      });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `amina-pipeline-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch (e) {
      console.error(e);
      alert(e instanceof Error ? e.message : "Export failed");
    } finally {
      setExportBusy(false);
    }
  }

  function pickLead(lead: CrmLead) {
    setSelectedId(lead.id);
    setNotes(lead.crm_notes ?? "");
    setAssignedTo(lead.assigned_to ?? "");
    notesLeadId.current = lead.id;
  }

  function patchLead(updated: CrmLead) {
    setLeads((prev) => prev.map((l) => (l.id === updated.id ? updated : l)));
  }


  const allSelected = leads.length > 0 && selectedIds.size === leads.length;
  const someSelected = selectedIds.size > 0;

  function toggleSelect(id: number) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleSelectAll() {
    if (allSelected) setSelectedIds(new Set());
    else setSelectedIds(new Set(leads.map((l) => l.id)));
  }

  function selectAllLeads() {
    setSelectedIds(new Set(leads.map((l) => l.id)));
  }

  async function bulkRemove() {
    const ids = [...selectedIds];
    if (!ids.length) return;
    const eraseAll = leads.length > 0 && ids.length === leads.length;
    if (!confirmEraseLeads(ids, leads, eraseAll)) return;
    setBusy(true);
    try {
      const BATCH = 200;
      for (let i = 0; i < ids.length; i += BATCH) {
        await deleteCrmLeadsBulk(ids.slice(i, i + BATCH));
      }
      setSelectedIds(new Set());
      setSelectedId(null);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function submitManual(e: FormEvent) {
    e.preventDefault();
    if (!manual.name.trim()) {
      setManualError("Company name is required.");
      return;
    }
    setManualError("");
    setManualBusy(true);
    try {
      const created = await createManualLead({
        name: manual.name.trim(),
        city: manual.city.trim() || undefined,
        state: manual.state.trim() || undefined,
        phone: manual.phone.trim() || undefined,
        email: manual.email.trim() || undefined,
        website: manual.website.trim() || undefined,
        industry: manual.industry.trim() || undefined,
        source_note: manual.source_note.trim() || undefined,
        crm_notes: manual.crm_notes.trim() || undefined,
        assigned_to: manual.assigned_to.trim() || undefined,
      });
      setShowManual(false);
      setManual({
        name: "", city: "", state: "", phone: "", email: "", website: "",
        industry: "", source_note: "", crm_notes: "", assigned_to: "",
      });
      await load();
      setSelectedId(created.id);
      pickLead(created);
    } catch (err) {
      setManualError(err instanceof Error ? err.message : "Could not add listing");
    } finally {
      setManualBusy(false);
    }
  }

  async function save(patch: Parameters<typeof updateCrmLead>[1]) {
    if (!selected) return;
    setBusy(true);
    try {
      const updated = await updateCrmLead(selected.id, patch);
      patchLead(updated);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
      fetchPipeline().then(setPipeline).catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pipeline-office mx-auto max-w-[100%] px-1">
      <header className="pipeline-toolbar panel mb-3 flex flex-wrap items-center gap-3 px-4 py-3">
        <h1 className="text-lg font-bold text-[var(--color-navy)]">Pipeline</h1>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <span className="pipeline-stat-pill">Total <strong>{pipeline?.total ?? 0}</strong></span>
          <span className="pipeline-stat-pill">New <strong>{pipeline?.new ?? 0}</strong></span>
          <span className="pipeline-stat-pill">Won <strong>{pipeline?.won ?? 0}</strong></span>
          <Button type="button" variant="ghost" className="!py-1.5 !text-xs" onClick={() => setShowManual((v) => !v)}>
            {showManual ? "Close form" : "+ Add manual listing"}
          </Button>
          {isAdmin && teamUsers.length > 0 && (
            <label className="flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
              <span className="whitespace-nowrap">Send CSV to</span>
              <select
                className="rounded border border-[var(--color-line)] bg-white px-2 py-1.5 text-xs text-[var(--color-navy)]"
                value={importTargetUser}
                onChange={(e) => setImportTargetUser(e.target.value)}
                disabled={importBusy}
                aria-label="Target user pipeline for CSV import"
              >
                <option value="">My pipeline</option>
                {teamUsers
                  .filter((u) => u.username !== user)
                  .map((u) => (
                    <option key={u.username} value={u.username}>
                      {u.display_name?.trim() || u.nickname?.trim() || u.username}
                    </option>
                  ))}
              </select>
            </label>
          )}
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            aria-hidden
            onChange={onCsvFilePicked}
          />
          <Button
            type="button"
            className="!py-1.5 !text-xs"
            disabled={importBusy || loadingList}
            onClick={() => csvInputRef.current?.click()}
            title={
              isAdmin && importTargetUser
                ? `Import leads into ${importTargetUser}'s pipeline (CSV must include a Name or Company column)`
                : "Import leads from a CSV file (must include a Name or Company column)"
            }
          >
            {importBusy ? "Importing…" : isAdmin && importTargetUser ? "Send CSV" : "Upload CSV"}
          </Button>
          <Link
            to="/finder"
            className="rounded border border-[var(--color-brand)] bg-[var(--color-brand-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--color-brand)] hover:bg-[#dce6ef]"
          >
            Find leads
          </Link>
        </div>
      </header>


      {showManual && (
        <Panel className="mb-3 border-[var(--color-brand)]/30 p-4">
          <h2 className="text-sm font-bold text-[var(--color-navy)]">Add manual listing</h2>
          <p className="mt-1 text-xs text-[var(--color-muted)]">
            Import a lead from a referral, purchased list, conference, or any source outside the automated search.
            You can also{" "}
            <button
              type="button"
              className="font-semibold text-[var(--color-brand)] underline underline-offset-2 hover:no-underline"
              disabled={importBusy}
              onClick={() => csvInputRef.current?.click()}
            >
              upload a CSV file
            </button>{" "}
            to add many listings at once.
          </p>
          <form onSubmit={submitManual} className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Input label="Company name *" value={manual.name} onChange={(e) => setManual((m) => ({ ...m, name: e.target.value }))} required />
            <Input label="City" value={manual.city} onChange={(e) => setManual((m) => ({ ...m, city: e.target.value }))} />
            <Input label="State" value={manual.state} onChange={(e) => setManual((m) => ({ ...m, state: e.target.value }))} placeholder="NY" />
            <Input label="Phone" value={manual.phone} onChange={(e) => setManual((m) => ({ ...m, phone: e.target.value }))} />
            <Input label="Email" type="email" value={manual.email} onChange={(e) => setManual((m) => ({ ...m, email: e.target.value }))} />
            <Input label="Website" value={manual.website} onChange={(e) => setManual((m) => ({ ...m, website: e.target.value }))} placeholder="https://" />
            <Input label="Industry" value={manual.industry} onChange={(e) => setManual((m) => ({ ...m, industry: e.target.value }))} />
            <Input label="Where did you find them?" value={manual.source_note} onChange={(e) => setManual((m) => ({ ...m, source_note: e.target.value }))} placeholder="e.g. broker list, trade show" className="sm:col-span-2" />
            <Input label="Assigned to" value={manual.assigned_to} onChange={(e) => setManual((m) => ({ ...m, assigned_to: e.target.value }))} />
            <label className="block text-sm sm:col-span-2 lg:col-span-3">
              <span className="mb-1.5 block font-medium">Notes</span>
              <textarea className="w-full rounded-lg border border-[var(--color-line)] px-3 py-2 text-sm" rows={2} value={manual.crm_notes} onChange={(e) => setManual((m) => ({ ...m, crm_notes: e.target.value }))} />
            </label>
            {manualError && <p className="text-sm text-[var(--color-danger)] sm:col-span-2 lg:col-span-3" role="alert">{manualError}</p>}
            <div className="flex gap-2 sm:col-span-2 lg:col-span-3">
              <Button type="submit" disabled={manualBusy}>{manualBusy ? "Adding…" : "Add to pipeline"}</Button>
              <Button type="button" variant="ghost" onClick={() => setShowManual(false)}>Cancel</Button>
            </div>
          </form>
        </Panel>
      )}

      <div className="panel mb-3 flex flex-wrap items-center gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => setFilter("all")}
          className={`pipeline-tab ${filter === "all" ? "pipeline-tab-active" : ""}`}
        >
          All <span className="tabular-nums">{pipeline?.total ?? 0}</span>
        </button>
        {STATUSES.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => setFilter(filter === s.id ? "all" : s.id)}
            className={`pipeline-tab ${filter === s.id ? "pipeline-tab-active" : ""}`}
          >
            {s.label} <span className="tabular-nums">{pipeline?.[s.id] ?? 0}</span>
          </button>
        ))}
        <span className="mx-1 h-5 w-px bg-[var(--color-line)]" />
        <label className="flex items-center gap-1.5 text-xs text-[var(--color-muted)]">
          <input
            type="checkbox"
            checked={hotOnly}
            onChange={(e) => setHotOnly(e.target.checked)}
            className="accent-[var(--color-brand)]"
          />
          Hot prospects only
        </label>
        <input
          type="search"
          className="pipeline-search"
          placeholder="Search…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search pipeline"
        />
        <Button variant="ghost" className="!py-1 !text-xs" disabled={loadingList} onClick={() => load()}>
          {loadingList ? "…" : "Refresh"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="!py-1 !text-xs"
          disabled={exportBusy || loadingList || (pipeline?.total ?? 0) === 0}
          onClick={() => downloadPipelineCsv()}
        >
          {exportBusy ? "Exporting…" : "Download CSV"}
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="!py-1 !text-xs"
          disabled={loadingList || leads.length === 0}
          onClick={() => copyBulkEmails(false)}
          title="Comma-separated addresses for your email To field"
        >
          Copy all emails
        </Button>
        {leads.length > 0 && (
          <>
            <span className="mx-1 h-5 w-px bg-[var(--color-line)]" />
            <button
              type="button"
              className="pipeline-tab"
              onClick={allSelected ? () => setSelectedIds(new Set()) : selectAllLeads}
              disabled={busy}
            >
              {allSelected ? "Deselect all" : `Select all (${leads.length})`}
            </button>
          </>
        )}
      </div>


      {someSelected && (
        <div className="panel mb-3 flex flex-wrap items-center gap-3 border-[var(--color-danger)]/25 bg-red-50/40 px-4 py-2">
          <span className="text-sm font-semibold text-[var(--color-navy)]">
            {selectedIds.size} of {leads.length} selected
          </span>
          {!allSelected && (
            <Button type="button" variant="ghost" className="!py-1 !text-xs" onClick={selectAllLeads}>
              Select all
            </Button>
          )}
          <Button type="button" variant="ghost" className="!py-1 !text-xs" onClick={() => copyBulkEmails(true)}>
            Copy emails (selected)
          </Button>
          <Button type="button" variant="ghost" className="!py-1 !text-xs" onClick={() => setSelectedIds(new Set())}>
            Clear selection
          </Button>
          {allSelected ? (
            <Button type="button" variant="danger" className="!py-1 !text-xs ml-auto" disabled={busy} onClick={bulkRemove}>
              Remove all ({leads.length})
            </Button>
          ) : (
            <Button type="button" variant="danger" className="!py-1 !text-xs ml-auto" disabled={busy} onClick={bulkRemove}>
              Remove selected ({selectedIds.size})
            </Button>
          )}
        </div>
      )}

      {emailCopyMsg && (
        <p className="mb-3 rounded-lg border border-[var(--color-brand)]/30 bg-[var(--color-brand-soft)] px-3 py-2 text-xs text-[var(--color-navy)]" role="status">
          {emailCopyMsg}
        </p>
      )}

      {importMsg && (
        <p className="mb-3 rounded-lg border border-[var(--color-brand)]/30 bg-[var(--color-brand-soft)] px-3 py-2 text-xs text-[var(--color-navy)]" role="status">
          {importMsg}
        </p>
      )}

      <div className={`pipeline-layout${selectedId != null ? " pipeline-detail-open" : ""}`}>
        <section className="panel pipeline-sheet flex min-h-0 flex-col overflow-hidden p-0">
          {loadingList && (
            <div className="border-b border-[var(--color-line)] px-3 py-1.5 text-xs text-[var(--color-muted)]">
              Loading…
            </div>
          )}
          {leads.length === 0 && !loadingList ? (
            <EmptyState
              title="No leads"
              description="Run a search in Find leads, add a manual listing, or clear filters."
              action={
                <div className="flex flex-wrap gap-2 justify-center">
                  <Button type="button" onClick={() => setShowManual(true)}>Add manual listing</Button>
                  <Link to="/finder"><Button variant="ghost">Find leads</Button></Link>
                </div>
              }
            />
          ) : (
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="pipeline-table">
                <thead>
                  <tr>
                    <th className="w-8">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        aria-label="Select all"
                        className="accent-[var(--color-brand)]"
                      />
                    </th>
                    <th className="pipeline-col-sticky">Company</th>
                    <th className="pipeline-col-city">City</th>
                    <th className="pipeline-col-email">Email</th>
                    <th className="pipeline-col-phone">Phone</th>
                    <th className="pipeline-col-intent">Intent</th>
                    <th className="pipeline-col-signals">Signals</th>
                    <th className="pipeline-col-score text-right">Score</th>
                    <th className="pipeline-col-stage">Stage</th>
                  </tr>
                </thead>
                <tbody>
                  {leads.map((l) => {
                    const enr = (l.enrichment || {}) as Record<string, unknown>;
                    const tier = interceptTier(enr);
                    const hot = isLoanSeeker(enr);
                    return (
                      <tr
                        key={l.id}
                        onClick={() => pickLead(l)}
                        className={`cursor-pointer ${selectedId === l.id ? "pipeline-row-selected" : ""} ${selectedIds.has(l.id) ? "!bg-[#eef3f8]" : ""}`}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedIds.has(l.id)}
                            onChange={() => toggleSelect(l.id)}
                            aria-label={`Select ${l.name}`}
                            className="accent-[var(--color-brand)]"
                          />
                        </td>
                        <td className="pipeline-col-sticky font-medium text-[var(--color-navy)]">
                          <span className="block max-w-[280px] truncate" title={l.name}>
                            {l.name}
                          </span>
                          <span className="flex flex-wrap items-center gap-1">
                            {l.source === "manual" && (
                              <span className="rounded bg-amber-100 px-1 text-[9px] font-bold uppercase text-amber-900">Manual</span>
                            )}
                            {l.industry && (
                              <span className="truncate text-[10px] font-normal text-[var(--color-faint)]">{l.industry}</span>
                            )}
                          </span>
                        </td>
                        <td className="pipeline-col-city truncate text-[var(--color-muted)]">
                          {l.city}
                          {l.state ? `, ${l.state}` : ""}
                        </td>
                        <td className="pipeline-col-email truncate text-[11px]">
                          {(() => {
                            const em = resolveEmail(l.email, l.enrichment as Record<string, unknown>);
                            return em ? (
                              <a href={`mailto:${em}`} className="text-[var(--color-brand)] hover:underline" onClick={(e) => e.stopPropagation()}>
                                {em}
                              </a>
                            ) : (
                              "—"
                            );
                          })()}
                        </td>
                        <td
                          className="pipeline-col-phone font-mono"
                          title={resolvePhone(l.phone, l.enrichment as Record<string, unknown>) || undefined}
                        >
                          {resolvePhone(l.phone, l.enrichment as Record<string, unknown>) || "—"}
                        </td>
                        <td className="pipeline-col-intent">
                          {hot && tier && tier !== "watch" ? (
                            <span className={`pipeline-intent pipeline-intent-${tier}`}>
                              {interceptLabel(tier)} {loanIntentScore(enr)}
                            </span>
                          ) : (
                            <span className="text-[var(--color-faint)]">—</span>
                          )}
                        </td>
                        <td className="pipeline-col-signals text-[11px] text-[var(--color-muted)]" title={signalSummary(enr)}>
                          <span className="pipeline-signals-text">{signalSummary(enr) || "—"}</span>
                        </td>
                        <td className="pipeline-col-score text-right font-semibold tabular-nums text-[var(--color-brand)]">
                          {l.lead_score}
                        </td>
                        <td className="pipeline-col-stage">
                          <span className="pipeline-stage">{stageLabel(l.crm_status)}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <aside className="panel pipeline-detail flex flex-col overflow-hidden">
          {selected ? (
            <>
              <div className="pipeline-detail-header border-b border-[var(--color-line)]">
                <button type="button" className="pipeline-detail-close" onClick={() => setSelectedId(null)}>
                  ← Back to pipeline
                </button>
                <p className="text-[10px] uppercase tracking-wide text-[var(--color-muted)]">Selected</p>
                <h2 className="text-base font-bold text-[var(--color-navy)]">{selected.name}</h2>
                {saved && <span className="text-xs text-[var(--color-brand)]">Saved</span>}
              </div>
              <div className="pipeline-detail-body min-h-0 flex-1 overflow-y-auto">
                <LeadIntelPanel lead={selected} />
                <div className="mt-3 space-y-1 text-xs text-[var(--color-muted)]">
                  {(() => {
                    const ph = resolvePhone(selected.phone, selected.enrichment as Record<string, unknown>);
                    const em = resolveEmail(selected.email, selected.enrichment as Record<string, unknown>);
                    return (
                      <>
                        {ph && (
                          <p className="flex flex-wrap items-center gap-2">
                            <span>☎ {ph}</span>
                            <Button
                              type="button"
                              className="!py-0.5 !px-2 !text-[10px]"
                              onClick={() => openDialer({ number: ph, leadId: selected.id, leadName: selected.name })}
                            >
                              Call
                            </Button>
                          </p>
                        )}
                        {em && (
                          <p>
                            ✉{" "}
                            <a href={`mailto:${em}`} className="text-[var(--color-brand)] hover:underline">
                              {em}
                            </a>
                          </p>
                        )}
                      </>
                    );
                  })()}
                  {selected.website && (
                    <a
                      href={selected.website.startsWith("http") ? selected.website : `https://${selected.website}`}
                      className="text-[var(--color-brand)] hover:underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Website ↗
                    </a>
                  )}
                  {selected.source === "manual" &&
                    typeof (selected.enrichment as Record<string, unknown> | null)?.source_note === "string" && (
                    <p className="text-[var(--color-faint)]">
                      Source: {(selected.enrichment as Record<string, unknown>).source_note as string}
                    </p>
                  )}
                </div>
                <label className="mt-3 block text-xs">
                  <span className="font-medium">Stage</span>
                  <select
                    value={selected.crm_status}
                    disabled={busy}
                    onChange={(e) => save({ crm_status: e.target.value as CrmStatus })}
                    className="field-select mt-1 !py-1.5 !text-xs"
                  >
                    {STATUSES.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </label>
                <Input
                  label="Assigned"
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  onBlur={() => assignedTo !== (selected.assigned_to ?? "") && save({ assigned_to: assignedTo })}
                  className="mt-2 !text-xs"
                />
                <label className="mt-2 block text-xs">
                  <span className="font-medium">Notes</span>
                  <textarea
                    className="mt-1 min-h-[72px] w-full rounded border border-[var(--color-line)] px-2 py-1.5 text-xs"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    onBlur={() => notes !== (selected.crm_notes ?? "") && save({ crm_notes: notes })}
                  />
                </label>
              </div>
              <div className="flex flex-wrap gap-1 border-t border-[var(--color-line)] p-2">
                <Button variant="ghost" className="!py-1 !text-xs" disabled={busy} onClick={() => openDialer({ number: resolvePhone(selected.phone, selected.enrichment as Record<string, unknown>) ?? undefined, leadId: selected.id, leadName: selected.name })}>
                  Call
                </Button>
                <Button variant="ghost" className="!py-1 !text-xs" disabled={busy} onClick={() => logCrmActivity(selected.id, { channel: "call" }).then(load)}>
                  Log call
                </Button>
                <Button variant="ghost" className="!py-1 !text-xs" disabled={busy} onClick={() => logCrmActivity(selected.id, { channel: "email" }).then(load)}>
                  Log email
                </Button>
                <Button
                  variant="danger"
                  className="!py-1 !text-xs"
                  disabled={busy}
                  onClick={() => {
                    if (confirmEraseLeads([selected.id], leads, false)) {
                      deleteCrmLead(selected.id).then(() => {
                        setSelectedId(null);
                        setSelectedIds((prev) => {
                          const next = new Set(prev);
                          next.delete(selected.id);
                          return next;
                        });
                        load();
                      });
                    }
                  }}
                >
                  Remove
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-1 items-center justify-center p-6 text-center text-sm text-[var(--color-muted)]">
              Select a row to view intercept intel and update stage.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
