import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  createTeamUser,
  deleteTeamUser,
  deleteWorkspaceShare,
  fetchTeamUsers,
  fetchWorkspaceShares,
  grantWorkspaceShare,
  updateTeamUser,
  type TeamUser,
  type WorkspaceShare,
} from "../lib/api";
import { SessionLogsPanel } from "../components/SessionLogsPanel";
import { TrainingProgressPanel } from "../components/TrainingProgressPanel";
import { PrequalifyLinksPanel } from "../components/PrequalifyLinksPanel";
import { PreApplicationsAdminPanel } from "../components/PreApplicationsAdminPanel";
import { TeamProfilesPanel } from "../components/TeamProfilesPanel";
import { AdminCard } from "../components/AdminCard";
import { Button, Input, Select } from "../components/ui";

export function AdminPage() {
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [shares, setShares] = useState<WorkspaceShare[]>([]);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const [newUser, setNewUser] = useState({ username: "", password: "", role: "user" });
  const [pwUser, setPwUser] = useState("");
  const [newPw, setNewPw] = useState("");
  const [shareOwner, setShareOwner] = useState("");
  const [shareGrantee, setShareGrantee] = useState("");

  const load = useCallback(async () => {
    setError("");
    const [u, s] = await Promise.all([fetchTeamUsers(), fetchWorkspaceShares()]);
    setUsers(u);
    setShares(s);
  }, []);

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : "Load failed"));
  }, [load]);

  async function handleCreateUser(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    try {
      await createTeamUser(newUser);
      setNewUser({ username: "", password: "", role: "user" });
      setMsg("User created");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Create failed");
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    if (!pwUser || !newPw) return;
    setMsg("");
    try {
      await updateTeamUser(pwUser, { password: newPw });
      setNewPw("");
      setMsg(`Password updated for ${pwUser}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Update failed");
    }
  }

  async function handleRemoveUser(username: string) {
    if (!confirm(`Remove user ${username}?`)) return;
    try {
      await deleteTeamUser(username);
      setMsg(`Removed ${username}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed");
    }
  }

  async function handleGrantShare(e: FormEvent) {
    e.preventDefault();
    try {
      await grantWorkspaceShare(shareOwner, shareGrantee);
      setMsg(`Shared ${shareOwner}'s workspace with ${shareGrantee}`);
      setShareOwner("");
      setShareGrantee("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Share failed");
    }
  }

  const activeUsers = users.filter((u) => u.is_active);

  return (
    <div className="admin-page">
      <header className="admin-page-header">
        <p className="admin-page-kicker">Admin</p>
        <h1 className="admin-page-title">Team & workspace</h1>
        <p className="admin-page-lead">Users, training, access, and activity.</p>
      </header>

      {(error || msg) && (
        <div className="admin-page-flashes">
          {error && (
            <p className="admin-flash admin-flash-error" role="alert">
              {error}
            </p>
          )}
          {msg && <p className="admin-flash admin-flash-ok">{msg}</p>}
        </div>
      )}

      <section className="admin-page-section">
        <div className="admin-section-head">
          <h2 className="admin-section-label">Team</h2>
        </div>
        <div className="admin-page-grid admin-page-grid-team">
          <AdminCard title="Accounts" desc="CRM users and credentials." className="admin-card-accounts">
            <div className="admin-table-wrap">
              <table className="admin-table admin-table-compact">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th className="admin-table-actions-col" />
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.username}>
                      <td>
                        <span className="admin-table-primary">{u.username}</span>
                        {!u.is_active && <span className="admin-tag admin-tag-warn">inactive</span>}
                      </td>
                      <td>
                        <span className="admin-tag">{u.role}</span>
                      </td>
                      <td className="admin-table-actions-col">
                        {u.role !== "admin" && (
                          <Button variant="danger" type="button" className="admin-table-btn" onClick={() => handleRemoveUser(u.username)}>
                            Remove
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="admin-form-split">
              <form onSubmit={handleCreateUser} className="admin-form-block">
                <p className="admin-form-title">Add user</p>
                <div className="admin-form-fields">
                  <Input label="Username" value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} required />
                  <Input label="Password" type="password" value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} required />
                  <Select label="Role" value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </Select>
                  <div className="admin-form-action">
                    <Button type="submit">Create</Button>
                  </div>
                </div>
              </form>

              <form onSubmit={handleChangePassword} className="admin-form-block">
                <p className="admin-form-title">Reset password</p>
                <div className="admin-form-fields">
                  <Select label="User" value={pwUser} onChange={(e) => setPwUser(e.target.value)}>
                    <option value="">Select…</option>
                    {users.map((u) => (
                      <option key={u.username} value={u.username}>
                        {u.username}
                      </option>
                    ))}
                  </Select>
                  <Input label="New password" type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} required />
                  <div className="admin-form-action admin-form-action-span">
                    <Button type="submit">Update</Button>
                  </div>
                </div>
              </form>
            </div>
          </AdminCard>

          <TrainingProgressPanel />
        </div>
      </section>

      <section className="admin-page-section">
        <div className="admin-section-head">
          <h2 className="admin-section-label">Access & links</h2>
        </div>
        <div className="admin-page-grid admin-page-grid-2">
          <PrequalifyLinksPanel />
          <AdminCard title="Workspace sharing" desc="Allow one user to view another's pipeline.">
            {shares.length > 0 ? (
              <div className="admin-table-wrap admin-table-wrap-flush">
                <table className="admin-table admin-table-compact">
                  <thead>
                    <tr>
                      <th>Viewer</th>
                      <th>Workspace</th>
                      <th className="admin-table-actions-col" />
                    </tr>
                  </thead>
                  <tbody>
                    {shares.map((s) => (
                      <tr key={s.id}>
                        <td>{s.grantee_username}</td>
                        <td>{s.owner_username}</td>
                        <td className="admin-table-actions-col">
                          <Button variant="ghost" type="button" className="admin-table-btn" onClick={() => deleteWorkspaceShare(s.id).then(load)}>
                            Revoke
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="admin-empty">No shares configured.</p>
            )}

            <form onSubmit={handleGrantShare} className="admin-inline-form">
              <Select label="Owner workspace" value={shareOwner} onChange={(e) => setShareOwner(e.target.value)}>
                <option value="">Select owner…</option>
                {activeUsers.map((u) => (
                  <option key={u.username} value={u.username}>
                    {u.username}
                  </option>
                ))}
              </Select>
              <Select label="Can view" value={shareGrantee} onChange={(e) => setShareGrantee(e.target.value)}>
                <option value="">Select user…</option>
                {activeUsers.map((u) => (
                  <option key={u.username} value={u.username}>
                    {u.username}
                  </option>
                ))}
              </Select>
              <div className="admin-form-action">
                <Button type="submit">Grant</Button>
              </div>
            </form>
          </AdminCard>
        </div>
      </section>

      <section className="admin-page-section">
        <div className="admin-section-head">
          <h2 className="admin-section-label">Activity</h2>
        </div>
        <div className="admin-page-grid admin-page-grid-2">
          <PreApplicationsAdminPanel />
          <SessionLogsPanel />
        </div>
      </section>

      <section className="admin-page-section admin-page-section-last">
        <div className="admin-section-head">
          <h2 className="admin-section-label">Profiles</h2>
        </div>
        <TeamProfilesPanel />
      </section>
    </div>
  );
}
