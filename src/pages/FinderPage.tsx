import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  exportCsvBlob,
  interceptLabel,
  interceptTier,
  listBusinesses,
  listSearchResults,
  pollJob,
  loanIntentScore,
  fetchStateCities,
  startSearch,
  type Business,
} from "../lib/api";
import { LeadIntelPanel } from "../components/LeadIntelPanel";
import { Badge, Button, Panel, Select } from "../components/ui";
import { copyEmailsForBulkSend } from "../lib/bulkEmail";
import { resolveContactName, resolveEmail, resolvePhone } from "../lib/leadIntel";
import { loanTypeLabel } from "../lib/loanCatalog";
import { runClientAdvancedEnrichment } from "../lib/runClientEnrichment";
import { getComputeBackend } from "../lib/gpuIntentBatch";

const US_STATES = [
  ["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],
  ["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["FL","Florida"],["GA","Georgia"],
  ["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],
  ["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],
  ["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],["MT","Montana"],
  ["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],["NM","New Mexico"],
  ["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],
  ["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],
  ["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],["WA","Washington"],
  ["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"],["DC","District of Columbia"],
] as const;

function worthTierLabel(tier?: string): string {
  const map: Record<string, string> = {
    micro: "Micro",
    small: "Small",
    mid: "Mid-market",
    growth: "Growth",
    enterprise: "Enterprise",
  };
  return tier ? map[tier] || tier : "";
}

function friendlyStatus(job?: { status: string; result_count: number }) {
  if (!job) return "";
  if (job.status === "running" || job.status === "pending") {
    return `Searching — ${job.result_count} businesses found so far…`;
  }
  if (job.status === "completed") return `Discovery complete — ${job.result_count} businesses`;
  if (job.status === "failed") return "Search failed — try again shortly";
  return job.status;
}

export function FinderPage() {
  const [state, setState] = useState("NY");
  const [city, setCity] = useState("");
  const [cityOptions, setCityOptions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [progressPct, setProgressPct] = useState<number | null>(null);
  const [leads, setLeads] = useState<Business[]>([]);
  const [error, setError] = useState("");
  const [computeLabel, setComputeLabel] = useState("");
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [emailCopyMsg, setEmailCopyMsg] = useState("");

  const stateName = US_STATES.find(([c]) => c === state)?.[1] ?? state;

  useEffect(() => {
    fetchStateCities(state)
      .then((d) => setCityOptions(d.cities.map((c) => c.name)))
      .catch(() => setCityOptions([]));
  }, [state]);

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    setError("");
    setProgressPct(5);

    if (!state.trim()) {
      setError("Select a state to search.");
      return;
    }

    setBusy(true);
    setStatus(city ? `Starting search in ${city}, ${stateName}…` : `Searching all cities in ${stateName}…`);
    setLeads([]);
    try {
      const { job_id } = await startSearch({ state: state.trim(), ...(city ? { city } : {}) });
      setProgressPct(15);
      let lastCount = 0;
      let jobDone = false;
      for (let i = 0; i < 300; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const job = await pollJob(job_id);
        setStatus(job.city ? `Searching ${job.city}… (${job.result_count} saved)` : friendlyStatus(job));
        setProgressPct(Math.min(15 + Math.floor((i / 300) * 40), 55));
        if (job.result_count > lastCount) lastCount = job.result_count;
        if (job.status === "completed") {
          jobDone = true;
          if (job.result_count === 0 && job.error_message) setError(job.error_message);
          break;
        }
        if (job.status === "failed") throw new Error(job.error_message ?? "Search failed");
      }
      if (!jobDone && lastCount > 0) {
        setStatus(`Search still running — showing ${lastCount} saved so far…`);
      }

      let rows = await listSearchResults(job_id, 200);
      if (rows.length === 0) {
        await new Promise((r) => setTimeout(r, 1500));
        rows = await listSearchResults(job_id, 200);
      }
      if (rows.length === 0) {
        rows = await listBusinesses({
          state: state.trim(),
          city: city || undefined,
          min_score: 0,
          limit: 200,
          job_id,
        });
      }

      setProgressPct(rows.length > 0 ? 60 : 95);
      if (rows.length > 0) {
        const backend = await getComputeBackend();
        setComputeLabel(backend === "webgpu" ? "WebGPU + CPU" : "CPU");
        setStatus(`Scanning websites for owner contact & all loan types (${backend === "webgpu" ? "GPU + CPU" : "CPU"})…`);
        rows = await runClientAdvancedEnrichment(
          rows,
          "all",
          (p) => {
            if (p.phase === "snapshots") {
              setProgressPct(60 + Math.floor((p.done / Math.max(p.total, 1)) * 20));
              setStatus(p.note || `Fetching public pages… ${p.done}/${p.total}`);
            } else if (p.phase === "parsing") {
              setProgressPct(80 + Math.floor((p.done / Math.max(p.total, 1)) * 12));
              setStatus(`Extracting owner info & loan signals… ${p.done}/${p.total}`);
            } else if (p.phase === "gpu") {
              setProgressPct(94);
              setStatus("Scoring all loan types…");
            } else if (p.phase === "saving") {
              setProgressPct(98);
              setStatus("Saving leads…");
            }
          },
          true,
        );
      }

      rows.sort((a, b) => {
        const ar = (a.enrichment as Record<string, unknown>) || {};
        const br = (b.enrichment as Record<string, unknown>) || {};
        const aScore = Number(ar.owner_rank_score ?? ar.owner_priority_score ?? a.lead_score) || 0;
        const bScore = Number(br.owner_rank_score ?? br.owner_priority_score ?? b.lead_score) || 0;
        return bScore - aScore;
      });
      setLeads(rows);
      if (rows.length > 0) setSelectedId(rows[0].id);
      setProgressPct(100);
      const withOwners = rows.filter((r) => (r.enrichment as Record<string, unknown>)?.contact_name).length;
      setStatus(`Done — ${rows.length} businesses (${withOwners} with owner names) in ${state}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      setProgressPct(null);
    } finally {
      setBusy(false);
    }
  }

  async function copyAllEmails() {
    setEmailCopyMsg("");
    try {
      const r = await copyEmailsForBulkSend(leads);
      if (!r.ok) {
        setEmailCopyMsg("No email addresses in these results.");
        return;
      }
      const skip = r.skipped > 0 ? ` (${r.skipped} without email)` : "";
      setEmailCopyMsg(`Copied ${r.count} address${r.count === 1 ? "" : "es"}${skip}`);
      setTimeout(() => setEmailCopyMsg(""), 6000);
    } catch {
      setEmailCopyMsg("Could not copy — check clipboard permission.");
    }
  }

  const selectedLead = selectedId != null ? leads.find((l) => l.id === selectedId) : null;
  return (
    <div className="finder-page">
      <header className="finder-hero">
        <div className="finder-hero-text">
          <p className="finder-hero-kicker">City-by-city lead search</p>
          <h1 className="finder-hero-title">Find business owners</h1>
          <p className="finder-hero-desc">
            Pick a state (and optionally one city). We scan every city on the map for local businesses, then enrich websites for owner contact info —
            personal and business loan signals, owner contact info, and company details.
          </p>
        </div>
        <div className="finder-hero-actions">
          <Link to="/crm" className="finder-hero-link">Open Pipeline</Link>
        </div>
      </header>

      <div className="finder-main">
        <Panel glow className="finder-search-panel">
          <div className="finder-preview">
            <p className="finder-preview-title">Search plan</p>
            <ul className="finder-preview-list">
              <li>{city ? `${city}, ${stateName}` : `All major cities in ${stateName}`} — owner search per city</li>
              <li>All loan types: personal, SBA, MCA, equipment, CRE, working capital & more</li>
              <li>Owner names from maps & websites, plus email and phone when public</li>
              <li>Small business owners only — chains filtered out</li>
            </ul>
          </div>

          <form onSubmit={handleSearch} className="finder-form">
            <section className="finder-section">
              <h3 className="finder-section-title">State & city</h3>
              <p className="finder-section-desc mb-4">
                Search every major city in the state, or pick one city. Each city uses OSM maps, domain WHOIS (RDAP), and website scans — no paid APIs.
              </p>
              <Select label="State" value={state} onChange={(e) => { setState(e.target.value); setCity(""); }} required className="max-w-md">
                {US_STATES.map(([code, name]) => (
                  <option key={code} value={code}>{name}</option>
                ))}
              </Select>
              <Select label="City" value={city} onChange={(e) => setCity(e.target.value)} className="max-w-md mt-4">
                <option value="">All cities in state ({cityOptions.length || "…"})</option>
                {cityOptions.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </section>

            <div className="finder-actions">
              <Button type="submit" disabled={busy} className="finder-run-btn">
                {busy ? "Searching…" : city ? `Search ${city}` : `Search all ${stateName} cities`}
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={busy}
                onClick={() =>
                  exportCsvBlob().then((b) => {
                    const a = document.createElement("a");
                    a.href = URL.createObjectURL(b);
                    a.download = "owner-leads.csv";
                    a.click();
                  })
                }
              >
                Download CSV
              </Button>
            </div>
          </form>

          {(status || progressPct != null) && (
            <div className="finder-status" role="status">
              <div className="finder-status-head">
                <p className="finder-status-label">Progress</p>
                {progressPct != null && busy && <span className="finder-status-pct">{progressPct}%</span>}
              </div>
              {progressPct != null && busy && (
                <div className="finder-progress-track" aria-hidden>
                  <div className="finder-progress-fill" style={{ width: `${progressPct}%` }} />
                </div>
              )}
              {status && <p className="finder-status-text">{status}</p>}
              {computeLabel && !busy && <p className="finder-status-meta">Compute: {computeLabel}</p>}
            </div>
          )}
          {error && <p className="finder-error" role="alert">{error}</p>}
        </Panel>

        {leads.length > 0 && (
          <div className="finder-results">
            <Panel className="finder-results-panel">
              <div className="finder-results-header">
                <div>
                  <h2 className="finder-results-title">Results</h2>
                  <p className="finder-results-sub">{leads.length} businesses ranked by owner access & company worth · click a row for intel</p>
                </div>
                <div className="finder-results-actions">
                  <Button type="button" variant="ghost" className="!py-1.5 !text-xs" onClick={() => copyAllEmails()}>
                    Copy all emails
                  </Button>
                  <Link to="/crm" className="finder-results-cta">Open in Pipeline →</Link>
                </div>
              </div>
              <div className="finder-results-table-wrap">
                <table className="finder-results-table">
                  <thead>
                    <tr>
                      <th>Score</th>
                      <th>Owner / business</th>
                      <th>Contact</th>
                      <th>Location</th>
                      <th>Loan types</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leads.map((l) => (
                      <tr
                        key={l.id}
                        onClick={() => setSelectedId(l.id)}
                        className={selectedId === l.id ? "finder-results-row-active" : ""}
                      >
                        <td className="finder-results-score">{l.lead_score}</td>
                        <td>
                          {(() => {
                            const enr = l.enrichment as Record<string, unknown>;
                            const owner = resolveContactName(enr);
                            const title = enr.contact_title as string | undefined;
                            return (
                              <>
                                <div className="finder-results-name">{owner || "Owner TBD"}</div>
                                {title && <div className="text-xs text-[var(--color-muted)]">{title}</div>}
                                <div className="text-xs text-[var(--color-muted)] mt-1">{l.name}</div>
                              </>
                            );
                          })()}
                        </td>
                        <td className="finder-results-contact">
                          {(() => {
                            const enr = l.enrichment as Record<string, unknown>;
                            const ph = resolvePhone(l.phone, enr);
                            const em = resolveEmail(l.email, enr);
                            return (
                              <>
                                {ph && <span>{ph}</span>}
                                {em ? (
                                  <a href={`mailto:${em}`} className="finder-results-email" onClick={(e) => e.stopPropagation()}>{em}</a>
                                ) : !ph ? <span className="text-[var(--color-faint)]">—</span> : null}
                                {l.website && !l.website.includes(".example") && (
                                  <a
                                    href={l.website.startsWith("http") ? l.website : `https://${l.website}`}
                                    className="finder-results-web block text-xs"
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    {l.website.replace(/^https?:\/\//, "")}
                                  </a>
                                )}
                              </>
                            );
                          })()}
                        </td>
                        <td className="finder-results-loc">{l.city}{l.state ? `, ${l.state}` : ""}</td>
                        <td className="finder-results-badges">
                          {(() => {
                            const enr = l.enrichment as Record<string, unknown>;
                            const tier = interceptTier(enr);
                            const worth = enr.company_worth_tier as string | undefined;
                            const personal = enr.personal_gains_score as number | undefined;
                            const types = (enr.loan_types_detected as string[]) || [];
                            return (
                              <>
                                {worth ? (
                                  <Badge variant="status">{worthTierLabel(worth)}{personal ? ` · ${Math.round(personal)}` : ""}</Badge>
                                ) : null}
                                {tier && tier !== "watch" ? (
                                  <Badge variant="live">{interceptLabel(tier)} {loanIntentScore(enr)}</Badge>
                                ) : null}
                                {types.slice(0, 3).map((t) => (
                                  <Badge key={t} variant="status">{loanTypeLabel(t)}</Badge>
                                ))}
                              </>
                            );
                          })()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
            {emailCopyMsg && <p className="finder-email-copy-msg" role="status">{emailCopyMsg}</p>}
            {selectedLead && (
              <Panel className="finder-intel-panel">
                <LeadIntelPanel lead={selectedLead} />
              </Panel>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
