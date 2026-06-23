import { useCallback, useEffect, useState } from "react";
import { fetchAdminPrequalifyLinks, type AdminPrequalifyLink } from "../lib/api";
import { Button } from "./ui";
import { AdminCard, AdminRefreshButton } from "./AdminCard";

export function PrequalifyLinksPanel() {
  const [rows, setRows] = useState<AdminPrequalifyLink[]>([]);
  const [copied, setCopied] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setRows(await fetchAdminPrequalifyLinks());
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => setRows([]));
  }, [load]);

  async function copyUrl(url: string, username: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(username);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      /* ignore */
    }
  }

  return (
    <AdminCard
      title="Prequalify links"
      desc="Personal links tag submissions by rep."
      actions={<AdminRefreshButton onClick={() => load()} disabled={busy} />}
    >
      <div className="admin-table-wrap">
        <table className="admin-table">
          <thead>
            <tr>
              <th>User</th>
              <th>Link</th>
              <th className="admin-table-actions-col" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.username}>
                <td>
                  <span className="admin-table-primary">{row.username}</span>
                  {!row.is_active && <span className="admin-tag admin-tag-warn">inactive</span>}
                </td>
                <td className="admin-table-mono">{row.url}</td>
                <td className="admin-table-actions-col">
                  <Button type="button" variant="ghost" className="admin-table-btn" onClick={() => copyUrl(row.url, row.username)}>
                    {copied === row.username ? "Copied" : "Copy"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminCard>
  );
}
