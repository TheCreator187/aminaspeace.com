import { useCallback, useEffect, useState } from "react";
import { fetchSessionDetail, fetchSessionLogs, type UserSessionLog } from "../lib/api";
import { Button, Select } from "./ui";
import { AdminCard, AdminRefreshButton } from "./AdminCard";

function fmt(iso: string | null | undefined) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
  } catch {
    return iso;
  }
}

function duration(login: string, logout: string | null, last: string | null) {
  const end = logout ? new Date(logout).getTime() : last ? new Date(last).getTime() : Date.now();
  const mins = Math.round((end - new Date(login).getTime()) / 60000);
  if (mins < 60) return `${mins}m`;
  return `${Math.floor(mins / 60)}h ${mins % 60}m`;
}

export function SessionLogsPanel() {
  const [rows, setRows] = useState<UserSessionLog[]>([]);
  const [filter, setFilter] = useState<"all" | "active">("active");
  const [selected, setSelected] = useState<UserSessionLog | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const data = await fetchSessionLogs({ active_only: filter === "active", limit: 80 });
      setRows(data);
    } finally {
      setBusy(false);
    }
  }, [filter]);

  useEffect(() => {
    load().catch(() => setRows([]));
  }, [load]);

  async function openDetail(sessionId: string) {
    const detail = await fetchSessionDetail(sessionId);
    setSelected(detail);
  }

  return (
    <>
      <AdminCard
        title="Sessions"
        desc="Login activity and page visits."
        actions={
          <div className="admin-card-action-group">
            <Select
              label=""
              value={filter}
              onChange={(e) => setFilter(e.target.value as "all" | "active")}
              className="admin-filter-select"
            >
              <option value="active">Active</option>
              <option value="all">All</option>
            </Select>
            <AdminRefreshButton onClick={() => load()} disabled={busy} />
          </div>
        }
      >
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Status</th>
                <th>Login</th>
                <th>Duration</th>
                <th className="admin-table-actions-col" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.session_id}>
                  <td>
                    <span className="admin-table-primary">{r.username}</span>
                  </td>
                  <td>
                    <span className={r.status === "active" ? "admin-tag admin-tag-ok" : "admin-tag"}>{r.status}</span>
                  </td>
                  <td className="admin-table-muted">{fmt(r.login_at)}</td>
                  <td>{duration(r.login_at, r.logout_at, r.last_seen_at)}</td>
                  <td className="admin-table-actions-col">
                    <button type="button" className="admin-link-btn" onClick={() => openDetail(r.session_id)}>
                      Details
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={5} className="admin-table-empty">
                    No sessions logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </AdminCard>

      {selected && (
        <div className="admin-modal-backdrop" role="presentation" onClick={() => setSelected(null)}>
          <div className="admin-modal panel" role="dialog" aria-labelledby="session-detail-title" onClick={(e) => e.stopPropagation()}>
            <header className="admin-modal-head">
              <div>
                <h3 id="session-detail-title" className="admin-card-title">
                  {selected.username} — session
                </h3>
                <p className="admin-card-desc admin-modal-sub">{selected.user_agent || "Unknown browser"}</p>
              </div>
              <Button variant="ghost" type="button" className="admin-card-refresh" onClick={() => setSelected(null)}>
                Close
              </Button>
            </header>
            <dl className="admin-detail-grid">
              <div>
                <dt>Session ID</dt>
                <dd className="admin-table-mono">{selected.session_id}</dd>
              </div>
              <div>
                <dt>IP</dt>
                <dd>{selected.ip_address || "—"}</dd>
              </div>
              <div>
                <dt>Login</dt>
                <dd>{fmt(selected.login_at)}</dd>
              </div>
              <div>
                <dt>Last seen</dt>
                <dd>{fmt(selected.last_seen_at)}</dd>
              </div>
            </dl>
            <h4 className="admin-modal-section">Activity</h4>
            <ol className="admin-activity-list">
              {(selected.activities || []).slice().reverse().map((a, i) => (
                <li key={i}>
                  <span className="admin-activity-time">{fmt(a.at)}</span>
                  <span className="admin-tag">{a.type}</span>
                  <span className="admin-activity-detail">{a.detail}</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </>
  );
}
