import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  fetchTeamUsers,
  deleteUserAvatar,
  updateUserProfile,
  uploadUserAvatar,
  type TeamUser,
  type UserProfileUpdate,
} from "../lib/api";
import { ProfileAvatarImage } from "./ProfileAvatarImage";
import { Button, Input } from "./ui";
import { AdminCard } from "./AdminCard";

type EditState = UserProfileUpdate & { open: boolean; avatarVersion: number };

function blankEdit(): EditState {
  return {
    open: false,
    avatarVersion: 0,
    nickname: "",
    display_name: "",
    email: "",
    phone: "",
    address: "",
    emergency_contact_name: "",
    linkedin: "",
  };
}

export function TeamProfilesPanel() {
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [editing, setEditing] = useState<Record<string, EditState>>({});
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setUsers(await fetchTeamUsers());
  }, []);

  useEffect(() => {
    load().catch((e) => setError(e instanceof Error ? e.message : "Load failed"));
  }, [load]);

  function openEditor(user: TeamUser) {
    setEditing((prev) => ({
      ...prev,
      [user.username]: {
        open: true,
        avatarVersion: prev[user.username]?.avatarVersion ?? 0,
        nickname: user.nickname ?? "",
        display_name: user.display_name ?? "",
        email: user.email ?? "",
        phone: user.phone ?? "",
        address: user.address ?? "",
        emergency_contact_name: user.emergency_contact_name ?? "",
        linkedin: user.linkedin ?? "",
      },
    }));
  }

  async function handleSave(username: string, e: FormEvent) {
    e.preventDefault();
    const row = editing[username];
    if (!row) return;
    setError("");
    setMsg("");
    try {
      await updateUserProfile(username, {
        nickname: row.nickname?.trim() || null,
        display_name: row.display_name?.trim() || null,
        email: row.email?.trim() || null,
        phone: row.phone?.trim() || null,
        address: row.address?.trim() || null,
        emergency_contact_name: row.emergency_contact_name?.trim() || null,
        linkedin: row.linkedin?.trim() || null,
      });
      setMsg(`Profile saved for ${username}`);
      setEditing((prev) => ({ ...prev, [username]: { ...row, open: false } }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    }
  }

  async function handleRemoveAvatar(username: string) {
    setError("");
    setMsg("");
    try {
      await deleteUserAvatar(username);
      setEditing((prev) => {
        const row = prev[username] ?? blankEdit();
        return { ...prev, [username]: { ...row, avatarVersion: row.avatarVersion + 1 } };
      });
      setMsg(`Photo removed for ${username}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Remove failed");
    }
  }

  async function handleAvatar(username: string, file: File | undefined) {
    if (!file) return;
    setError("");
    try {
      await uploadUserAvatar(username, file);
      setEditing((prev) => {
        const row = prev[username] ?? blankEdit();
        return { ...prev, [username]: { ...row, avatarVersion: row.avatarVersion + 1 } };
      });
      setMsg(`Photo updated for ${username}`);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    }
  }

  return (
    <AdminCard title="Team profiles" desc="Contact details and emergency contacts.">
      {error && (
        <p className="admin-flash admin-flash-error admin-flash-inline" role="alert">
          {error}
        </p>
      )}
      {msg && <p className="admin-flash admin-flash-ok admin-flash-inline">{msg}</p>}
      <ul className="admin-profile-list">
        {users.map((u) => {
          const row = editing[u.username];
          const open = row?.open;
          return (
            <li key={u.username} className="admin-profile-item">
              <div className="flex flex-wrap items-center gap-3">
                <ProfileAvatarImage
                  profile={u}
                  label={u.display_name?.trim() || u.username}
                  sizeClass="h-12 w-12 rounded-xl object-cover ring-1 ring-[var(--color-line)] text-sm"
                  cacheBust={row?.avatarVersion}
                />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-[var(--color-navy)]">
                    {u.display_name?.trim() || u.username}
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    @{u.username} · {u.role}
                    {u.email ? ` · ${u.email}` : ""}
                  </p>
                </div>
                <Button type="button" variant="ghost" onClick={() => openEditor(u)}>
                  {open ? "Editing" : "Edit profile"}
                </Button>
              </div>
              {open && row && (
                <form onSubmit={(e) => void handleSave(u.username, e)} className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <Input
                      label="Nickname"
                      value={row.nickname ?? ""}
                      onChange={(e) =>
                        setEditing((prev) => ({
                          ...prev,
                          [u.username]: { ...row, nickname: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label="Full name"
                      value={row.display_name ?? ""}
                      onChange={(e) =>
                        setEditing((prev) => ({
                          ...prev,
                          [u.username]: { ...row, display_name: e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="sm:col-span-2 space-y-2">
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-[var(--color-text)]">Photo</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/gif"
                        onChange={(e) => void handleAvatar(u.username, e.target.files?.[0])}
                        className="block w-full text-sm"
                      />
                    </label>
                    {u.avatar_url && (
                      <Button type="button" variant="ghost" onClick={() => void handleRemoveAvatar(u.username)}>
                        Remove photo
                      </Button>
                    )}
                  </div>
                  <Input
                    label="Email"
                    type="email"
                    value={row.email ?? ""}
                    onChange={(e) =>
                      setEditing((prev) => ({ ...prev, [u.username]: { ...row, email: e.target.value } }))
                    }
                  />
                  <Input
                    label="Telephone"
                    type="tel"
                    value={row.phone ?? ""}
                    onChange={(e) =>
                      setEditing((prev) => ({ ...prev, [u.username]: { ...row, phone: e.target.value } }))
                    }
                  />
                  <div className="sm:col-span-2">
                    <Input
                      label="Address"
                      value={row.address ?? ""}
                      onChange={(e) =>
                        setEditing((prev) => ({ ...prev, [u.username]: { ...row, address: e.target.value } }))
                      }
                    />
                  </div>
                  <Input
                    label="Emergency contact"
                    value={row.emergency_contact_name ?? ""}
                    onChange={(e) =>
                      setEditing((prev) => ({
                        ...prev,
                        [u.username]: { ...row, emergency_contact_name: e.target.value },
                      }))
                    }
                  />
                  <Input
                    label="LinkedIn"
                    type="url"
                    value={row.linkedin ?? ""}
                    onChange={(e) =>
                      setEditing((prev) => ({
                        ...prev,
                        [u.username]: { ...row, linkedin: e.target.value },
                      }))
                    }
                    placeholder="https://linkedin.com/in/..."
                  />
                  <div className="sm:col-span-2 flex gap-2">
                    <Button type="submit">Save</Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() =>
                        setEditing((prev) => ({
                          ...prev,
                          [u.username]: { ...row, open: false },
                        }))
                      }
                    >
                      Cancel
                    </Button>
                  </div>
                </form>
              )}
            </li>
          );
        })}
      </ul>
    </AdminCard>
  );
}
