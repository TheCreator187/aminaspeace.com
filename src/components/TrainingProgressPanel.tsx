import { useCallback, useEffect, useMemo, useState } from "react";
import { fetchAdminTrainingProgress, type AdminTrainingProgress } from "../lib/api";
import { AdminCard, AdminRefreshButton } from "./AdminCard";

export function TrainingProgressPanel() {
  const [rows, setRows] = useState<AdminTrainingProgress[]>([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setBusy(true);
    try {
      setRows(await fetchAdminTrainingProgress());
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    load().catch(() => setRows([]));
  }, [load]);

  const staff = useMemo(
    () =>
      rows
        .filter((r) => r.role !== "admin")
        .sort((a, b) => Number(b.is_active) - Number(a.is_active) || a.username.localeCompare(b.username)),
    [rows],
  );

  const summary = useMemo(() => {
    const active = staff.filter((r) => r.is_active);
    return {
      active: active.length,
      onboardDone: active.filter((r) => r.onboarding_completed).length,
      trainingDone: active.filter((r) => r.progress_pct >= 100).length,
    };
  }, [staff]);

  return (
    <AdminCard
      className="admin-card-training"
      title="Training"
      desc="Welcome tour and chapter completion."
      actions={
        summary.active > 0 ? (
          <div className="admin-training-summary">
            <span className="admin-chip">{summary.onboardDone}/{summary.active} tour</span>
            <span className="admin-chip">{summary.trainingDone}/{summary.active} done</span>
            <AdminRefreshButton onClick={() => load()} disabled={busy} />
          </div>
        ) : (
          <AdminRefreshButton onClick={() => load()} disabled={busy} />
        )
      }
    >
      {staff.length === 0 ? (
        <p className="admin-empty">No team members yet.</p>
      ) : (
        <div className="admin-training-grid">
          <div className="admin-training-row admin-training-row-head">
            <span>User</span>
            <span>Tour</span>
            <span>Progress</span>
            <span>Pitch</span>
          </div>
          {staff.map((row) => (
            <div
              key={row.username}
              className={`admin-training-row${row.is_active ? "" : " is-inactive"}`}
            >
              <span className="admin-training-user" title={row.username}>
                {row.username}
              </span>
              <span className={row.onboarding_completed ? "admin-status admin-status-ok" : "admin-status"}>
                {row.onboarding_completed ? "Done" : "—"}
              </span>
              <span className="admin-training-progress">
                <span className="admin-progress-track" aria-hidden>
                  <span className="admin-progress-fill" style={{ width: `${row.progress_pct}%` }} />
                </span>
                <span className="admin-progress-label">{row.progress_pct}%</span>
              </span>
              <span className="admin-training-pitch">{row.pitch_sections_filled}/5</span>
            </div>
          ))}
        </div>
      )}
    </AdminCard>
  );
}
