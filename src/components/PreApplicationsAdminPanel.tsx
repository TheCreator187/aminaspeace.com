import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { linkFromApplication } from "../lib/prequalApplication";
import { fetchPureCapitalApplications, type PureCapitalApplication } from "../lib/api";
import { Button } from "./ui";
import { AdminCard, AdminRefreshButton } from "./AdminCard";

function fmt(iso: string | null | undefined) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString(undefined, { dateStyle: "short", timeStyle: "short" });
  } catch {
    return iso;
  }
}

export function PreApplicationsAdminPanel() {
  const [rows, setRows] = useState<PureCapitalApplication[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      const data = await fetchPureCapitalApplications({ sync: true, source: "prequal" });
      setRows(data.slice(0, 12));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => setRows([]));
  }, [load]);

  return (
    <AdminCard
      title="Pre-applications"
      desc="Recent prequal submissions with rep attribution."
      actions={
        <div className="admin-card-action-group">
          <Link to="/pre-applications">
            <Button variant="ghost" type="button" className="admin-card-refresh">
              Open inbox
            </Button>
          </Link>
          <AdminRefreshButton onClick={() => load()} disabled={busy} />
        </div>
      }
    >
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>Applicant</th>
              <th>Business</th>
              <th>Rep</th>
              <th>Submitted</th>
              <th>Stage</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} className="admin-table-empty">
                  No pre-applications yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className="admin-table-primary">{row.contact_name}</span>
                    <span className="admin-table-sub">{row.email}</span>
                  </td>
                  <td className="admin-table-truncate">{row.business_name}</td>
                  <td>{linkFromApplication(row) ?? "—"}</td>
                  <td className="admin-table-muted">{fmt(row.submitted_at)}</td>
                  <td>
                    <span className="admin-tag">{row.status}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </AdminCard>
  );
}
