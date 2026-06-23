import { useCallback, useEffect, useState } from "react";
import {
  type ApplicantStatus,
  type BusinessApplicant,
  type PersonalApplicant,
  fetchBusinessApplicants,
  fetchPersonalApplicants,
  updateBusinessApplicant,
  updatePersonalApplicant,
} from "../lib/api";
import { Button, EmptyState, Input, Panel, SectionTitle, Badge } from "../components/ui";

const STATUSES: { id: ApplicantStatus; label: string }[] = [
  { id: "new", label: "New" },
  { id: "contacted", label: "Contacted" },
  { id: "qualified", label: "Qualified" },
  { id: "proposal", label: "Proposal" },
  { id: "won", label: "Won" },
  { id: "lost", label: "Lost" },
];

type Tab = "personal" | "business";

export function ApplicantsPage() {
  const [tab, setTab] = useState<Tab>("personal");
  const [filter, setFilter] = useState<ApplicantStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [personal, setPersonal] = useState<PersonalApplicant[]>([]);
  const [business, setBusiness] = useState<BusinessApplicant[]>([]);
  const [selectedP, setSelectedP] = useState<PersonalApplicant | null>(null);
  const [selectedB, setSelectedB] = useState<BusinessApplicant | null>(null);
  const [notes, setNotes] = useState("");
  const [assigned, setAssigned] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const params = {
      status: filter === "all" ? undefined : filter,
      q: search || undefined,
    };
    const [p, b] = await Promise.all([
      fetchPersonalApplicants(params),
      fetchBusinessApplicants(params),
    ]);
    setPersonal(p);
    setBusiness(b);
  }, [filter, search]);

  useEffect(() => {
    load().catch(console.error);
  }, [load]);

  const selected = tab === "personal" ? selectedP : selectedB;

  useEffect(() => {
    if (!selected) {
      setNotes("");
      setAssigned("");
      return;
    }
    setNotes(selected.notes ?? "");
    setAssigned(selected.assigned_to ?? "");
  }, [selected]);

  async function save() {
    if (!selected) return;
    setBusy(true);
    try {
      if (tab === "personal" && selectedP) {
        const u = await updatePersonalApplicant(selectedP.id, {
          status: selectedP.status,
          notes,
          assigned_to: assigned,
        });
        setSelectedP(u);
      } else if (tab === "business" && selectedB) {
        const u = await updateBusinessApplicant(selectedB.id, {
          status: selectedB.status,
          notes,
          assigned_to: assigned,
        });
        setSelectedB(u);
      }
      await load();
    } finally {
      setBusy(false);
    }
  }

  const list = tab === "personal" ? personal : business;

  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle title="Loan applicants">
        Real people and businesses who applied through your public forms — not scraped. Work these leads first.
      </SectionTitle>

      <div className="mb-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => { setTab("personal"); setSelectedB(null); }}
          className={`rounded-lg border px-4 py-2 text-sm font-medium ${tab === "personal" ? "pipeline-stage-active" : "border-[var(--color-line)]"}`}
        >
          Personal ({personal.length})
        </button>
        <button
          type="button"
          onClick={() => { setTab("business"); setSelectedP(null); }}
          className={`rounded-lg border px-4 py-2 text-sm font-medium ${tab === "business" ? "pipeline-stage-active" : "border-[var(--color-line)]"}`}
        >
          Business ({business.length})
        </button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => setFilter("all")} className={`rounded-lg border px-3 py-1.5 text-sm ${filter === "all" ? "pipeline-stage-active" : ""}`}>All</button>
        {STATUSES.map((s) => (
          <button key={s.id} type="button" onClick={() => setFilter(s.id)} className={`rounded-lg border px-3 py-1.5 text-sm ${filter === s.id ? "pipeline-stage-active" : ""}`}>{s.label}</button>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <Panel>
          <Input label="Search" placeholder="Name or email…" value={search} onChange={(e) => setSearch(e.target.value)} />
          {list.length === 0 ? (
            <EmptyState
              title="No applicants yet"
              description={tab === "personal"
                ? "Share the personal loan form link with prospects."
                : "Share the business financing form — link is on the public apply page."}
            />
          ) : (
            <div className="mt-4 max-h-[60vh] space-y-2 overflow-y-auto">
              {tab === "personal"
                ? personal.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedP(a)}
                      className={`w-full rounded-lg border px-3 py-3 text-left ${selectedP?.id === a.id ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]" : ""}`}
                    >
                      <p className="font-medium text-[var(--color-navy)]">{a.full_name}</p>
                      <p className="text-xs text-[var(--color-muted)]">{a.email} · {a.amount_requested ? `$${a.amount_requested.toLocaleString()}` : "Amount TBD"}</p>
                      <span className="mt-2 inline-block"><Badge variant="status">{a.status}</Badge></span>
                    </button>
                  ))
                : business.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => setSelectedB(a)}
                      className={`w-full rounded-lg border px-3 py-3 text-left ${selectedB?.id === a.id ? "border-[var(--color-brand)] bg-[var(--color-brand-soft)]" : ""}`}
                    >
                      <p className="font-medium text-[var(--color-navy)]">{a.business_name}</p>
                      <p className="text-xs text-[var(--color-muted)]">{a.contact_name} · {a.email}</p>
                      <span className="mt-2 inline-block"><Badge variant="status">{a.status}</Badge></span>
                    </button>
                  ))}
            </div>
          )}
        </Panel>

        <Panel className="h-fit lg:sticky lg:top-6">
          {selected ? (
            <>
              <p className="text-xs text-[var(--color-muted)]">Applicant #{selected.id} · {tab}</p>
              <h2 className="text-lg font-bold text-[var(--color-navy)]">
                {tab === "personal" ? (selected as PersonalApplicant).full_name : (selected as BusinessApplicant).business_name}
              </h2>
              <div className="mt-3 space-y-1 text-sm">
                <p>Email: {(selected as PersonalApplicant).email ?? (selected as BusinessApplicant).email}</p>
                {(selected.phone) && <p>Phone: {selected.phone}</p>}
                {tab === "personal" && (selected as PersonalApplicant).loan_purpose && (
                  <p>Purpose: {(selected as PersonalApplicant).loan_purpose}</p>
                )}
                {tab === "business" && (selected as BusinessApplicant).loan_purpose && (
                  <p>Purpose: {(selected as BusinessApplicant).loan_purpose}</p>
                )}
                <p className="text-xs text-[var(--color-faint)]">
                  Applied {new Date(selected.created_at).toLocaleString()}
                  {selected.consent_privacy ? " · Privacy ✓" : ""}
                  {selected.tcpa_consent ? " · TCPA ✓" : ""}
                </p>
              </div>
              <label className="mt-4 block">
                <span className="text-sm font-medium">Status</span>
                <select
                  className="field-select mt-1"
                  value={selected.status}
                  onChange={(e) => {
                    const st = e.target.value as ApplicantStatus;
                    if (tab === "personal" && selectedP) setSelectedP({ ...selectedP, status: st });
                    if (tab === "business" && selectedB) setSelectedB({ ...selectedB, status: st });
                  }}
                >
                  {STATUSES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                </select>
              </label>
              <Input label="Assigned to" value={assigned} onChange={(e) => setAssigned(e.target.value)} className="mt-3" />
              <label className="mt-3 block">
                <span className="text-sm font-medium">Notes</span>
                <textarea className="mt-1 min-h-[80px] w-full rounded-lg border border-[var(--color-line)] px-3 py-2 text-sm" value={notes} onChange={(e) => setNotes(e.target.value)} />
              </label>
              <Button className="mt-4 w-full" disabled={busy} onClick={() => save()}>Save</Button>
            </>
          ) : (
            <EmptyState title="Select an applicant" description="These are real form submissions ready for follow-up." />
          )}
        </Panel>
      </div>
    </div>
  );
}
